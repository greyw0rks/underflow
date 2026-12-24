// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface ICash {
    function confidentialTransferFrom(address from,address to,euint64 value) external returns(euint64);
    function confidentialTransfer(address to,euint64 value) external returns(euint64);
}

// Chain 97 sandbox. NOVA has six decimals and is issued solely for test rounds.
// This escrow is also the NOVA token. Each round reserves exactly 20x its cash cap.
contract Launch is ZamaBscConfig, ERC7984, ReentrancyGuard {
    ICash public constant cash=ICash(0xbD875FBC6048461f703691793049Da082CeF9e78);
    uint64 public constant MINIMUM=50e6;
    uint64 public constant MAXIMUM=5000e6;
    enum Phase { Missing, Open, Proving, Successful, Failed }
    struct Round {
        address project;
        uint64 closes;
        uint64 duration;
        uint64 target;
        Phase phase;
        euint64 raised;
        ebool result;
        euint64 released;
    }
    struct Position {
        euint64 deposit;
        euint64 withdrawn;
        euint64 refunded;
        bool claimed;
    }
    uint256 public count;
    uint64 public issued;
    mapping(uint256=>Round) public rounds;
    mapping(uint256=>mapping(address=>Position)) public positions;
    mapping(bytes32=>bool) private consumed;
    event Funded(uint256 indexed id,address indexed project);
    event Contributed(uint256 indexed id,address indexed investor,euint64 moved);
    event Closed(uint256 indexed id,bool success);
    event Claimed(uint256 indexed id,address indexed investor);
    event Paid(uint256 indexed id,address indexed investor,bool refund,euint64 moved);
    event Released(uint256 indexed id,bool cashPayout,euint64 moved);

    constructor() ERC7984("Underflow Test NOVA","NOVA","") {require(block.chainid==97);}

    function fund(uint64 target,uint64 window,uint64 duration) external nonReentrant returns(uint256 id){
        require(target>=MINIMUM && target<=500000e6);
        require(window>=60 && window<=30 days && duration>=60 && duration<=180 days);
        issued+=target*20; // Checked uint64 bound also guarantees supply headroom.
        _mint(address(this),FHE.asEuint64(target*20));
        id=++count;
        Round storage r=rounds[id];
        r.project=msg.sender;
        r.closes=uint64(block.timestamp)+window;
        r.duration=duration;
        r.target=target;
        r.phase=Phase.Open;
        r.raised=FHE.asEuint64(0);
        FHE.allowThis(r.raised);
        emit Funded(id,msg.sender);
    }
    function contribute(uint256 id,externalEuint64 input,bytes calldata proof) external nonReentrant {
        Round storage r=rounds[id];
        Position storage p=positions[id][msg.sender];
        require(r.phase==Phase.Open && block.timestamp<r.closes && !FHE.isInitialized(p.deposit));
        bytes32 key=externalEuint64.unwrap(input);
        require(proof.length>0 && !consumed[key]);
        consumed[key]=true;
        euint64 request=FHE.fromExternal(input,proof);
        ebool valid=FHE.and(FHE.ge(request,MINIMUM),FHE.le(request,MAXIMUM));
        euint64 available=FHE.sub(FHE.asEuint64(r.target),r.raised);
        euint64 take=FHE.select(valid,FHE.min(request,available),FHE.asEuint64(0));
        FHE.allowTransient(take,address(cash));
        euint64 moved=cash.confidentialTransferFrom(msg.sender,address(this),take);
        p.deposit=moved;
        FHE.allowThis(moved);
        FHE.allow(moved,msg.sender);
        r.raised=FHE.add(r.raised,moved);
        FHE.allowThis(r.raised);
        emit Contributed(id,msg.sender,moved);
    }
    function seal(uint256 id) external nonReentrant {
        Round storage r=rounds[id];
        require(r.phase==Phase.Open && block.timestamp>=r.closes);
        r.phase=Phase.Proving;
        r.result=FHE.eq(r.raised,r.target);
        FHE.allowThis(r.result);
        FHE.makePubliclyDecryptable(r.result);
    }
    function finalize(uint256 id,bool success,bytes calldata proof) external nonReentrant {
        Round storage r=rounds[id];
        require(r.phase==Phase.Proving);
        bytes32[] memory handles=new bytes32[](1);
        handles[0]=ebool.unwrap(r.result);
        FHE.checkSignatures(handles,abi.encode(success),proof);
        r.phase=success?Phase.Successful:Phase.Failed;
        emit Closed(id,success);
    }
    // Success pays the project in cUSDCMock. Failed rounds return test inventory.
    function release(uint256 id) external nonReentrant {
        Round storage r=rounds[id];
        bool success=r.phase==Phase.Successful;
        require((success||r.phase==Phase.Failed)&&msg.sender==r.project);
        euint64 goal=FHE.asEuint64(success?r.target:r.target*20);
        euint64 due=FHE.sub(goal,r.released);
        euint64 moved=success?_cashOut(due):_transfer(address(this),msg.sender,due);
        r.released=FHE.add(r.released,moved);
        _share(r.released);
        emit Released(id,success,moved);
    }
    function _share(euint64 value) private {
        FHE.allowThis(value);
        FHE.allow(value,msg.sender);
    }
    function _cashOut(euint64 value) private returns(euint64) {
        FHE.allowTransient(value,address(cash));
        return cash.confidentialTransfer(msg.sender,value);
    }
    function claim(uint256 id) external {
        Position storage p=positions[id][msg.sender];
        require(rounds[id].phase==Phase.Successful && !p.claimed && FHE.isInitialized(p.deposit));
        p.claimed=true;
        emit Claimed(id,msg.sender);
    }
    function withdraw(uint256 id) external nonReentrant {
        Round storage r=rounds[id];
        Position storage p=positions[id][msg.sender];
        require(p.claimed);
        uint64 elapsed=uint64(block.timestamp)-r.closes;
        euint64 total=FHE.mul(p.deposit,uint64(20));
        euint64 earned=total;
        if(elapsed<r.duration){
            euint64 linear=FHE.asEuint64(FHE.div(FHE.mul(FHE.asEuint128(p.deposit),uint128(elapsed)*18),uint128(r.duration)));
            earned=FHE.add(FHE.mul(p.deposit,uint64(2)),linear);
        }
        euint64 moved=_transfer(address(this),msg.sender,FHE.sub(earned,p.withdrawn));
        p.withdrawn=FHE.add(p.withdrawn,moved);
        _share(p.withdrawn);
        emit Paid(id,msg.sender,false,moved);
    }
    function refund(uint256 id) external nonReentrant {
        Position storage p=positions[id][msg.sender];
        require(rounds[id].phase==Phase.Failed && FHE.isInitialized(p.deposit));
        euint64 moved=_cashOut(FHE.sub(p.deposit,p.refunded));
        p.refunded=FHE.add(p.refunded,moved);
        _share(p.refunded);
        emit Paid(id,msg.sender,true,moved);
    }
}
