// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {FHE,euint64,externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IMilestoneAsset {
    function confidentialTransferFrom(address from,address to,euint64 amount) external returns(euint64);
    function confidentialTransfer(address to,euint64 amount) external returns(euint64);
    function decimals() external view returns(uint8);
}

// Independent testnet awards. Each milestone has a fixed recipient, terms digest,
// deadline and signer set. No administrator, upgrade path or arbitrary calls.
contract MilestoneVault is ReentrancyGuard,ZamaBscConfig {
    struct Award {
        address sponsor;
        address recipient;
        uint64 deadline;
        uint8 quorum;
        uint8 approvals;
        bytes32 terms;
        euint64 funded;
        euint64 paid;
    }
    IMilestoneAsset public immutable asset;
    uint256 public count;
    mapping(uint256=>Award) public awards;
    mapping(uint256=>mapping(address=>bool)) public signer;
    mapping(uint256=>mapping(address=>bool)) public voted;
    mapping(bytes32=>bool) private used;
    event Funded(uint256 indexed id,address indexed sponsor,address indexed recipient,bytes32 terms,address[] reviewers);
    event Vote(uint256 indexed id,address indexed reviewer,bool approve);
    event Settlement(uint256 indexed id,address indexed payee,bool refund,euint64 moved);

    constructor(IMilestoneAsset token){
        require(block.chainid==31337 || (block.chainid==97 && address(token)==0xbD875FBC6048461f703691793049Da082CeF9e78));
        require(token.decimals()==6);
        asset=token;
    }
    function fund(address recipient,bytes32 terms,uint64 deadline,address[] calldata reviewers,uint8 quorum,
        externalEuint64 input,bytes calldata proof) external nonReentrant returns(uint256 id){
        require(recipient!=address(0)&&recipient!=address(this)&&recipient!=address(asset)&&recipient!=msg.sender);
        require(terms!=0&&deadline>block.timestamp&&deadline<=block.timestamp+3650 days);
        require(quorum>=2&&quorum<=reviewers.length&&reviewers.length<=8);
        id=++count;
        for(uint256 i;i<reviewers.length;i++){
            address who=reviewers[i];
            require(who!=address(0)&&who!=msg.sender&&who!=recipient&&who!=address(this)&&who!=address(asset)&&!signer[id][who]);
            signer[id][who]=true;
        }
        bytes32 key=externalEuint64.unwrap(input);
        require(key!=0&&!used[key]&&proof.length!=0);
        used[key]=true;
        euint64 requested=FHE.fromExternal(input,proof);
        FHE.allowTransient(requested,address(asset));
        euint64 actual=asset.confidentialTransferFrom(msg.sender,address(this),requested);
        awards[id]=Award(msg.sender,recipient,deadline,quorum,0,terms,actual,FHE.asEuint64(0));
        _share(awards[id]);
        emit Funded(id,msg.sender,recipient,terms,reviewers);
    }
    function _share(Award storage a) private {
        FHE.allowThis(a.funded);
        FHE.allowThis(a.paid);
        FHE.allow(a.funded,a.sponsor);
        FHE.allow(a.funded,a.recipient);
        FHE.allow(a.paid,a.sponsor);
        FHE.allow(a.paid,a.recipient);
    }
    function vote(uint256 id,bytes32 terms,bool approve) external nonReentrant {
        Award storage a=awards[id];
        require(signer[id][msg.sender]&&terms==a.terms&&block.timestamp<a.deadline&&a.approvals<a.quorum);
        require(voted[id][msg.sender]!=approve);
        voted[id][msg.sender]=approve;
        if(approve) a.approvals++; else a.approvals--;
        emit Vote(id,msg.sender,approve);
    }
    // A quorum locks the recipient forever. Expiry without quorum locks the sponsor.
    // Only that payee may request the remaining encrypted balance, including retries.
    function claim(uint256 id) external nonReentrant {
        Award storage a=awards[id];
        bool refund=a.approvals<a.quorum;
        require(a.sponsor!=address(0)&&(!refund||block.timestamp>=a.deadline));
        require(msg.sender==(refund?a.sponsor:a.recipient));
        euint64 due=FHE.sub(a.funded,a.paid);
        FHE.allowTransient(due,address(asset));
        euint64 moved=asset.confidentialTransfer(msg.sender,due);
        a.paid=FHE.add(a.paid,moved);
        _share(a);
        emit Settlement(id,msg.sender,refund,moved);
    }
}
