// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {FHE,euint64,externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IMilestoneAsset} from "./MilestoneVault.sol";

// Isolated deposits, no shared spending authority or arbitrary calls.
// Both independent signers must activate a payroll before any stream can accrue.
contract TeamTreasury is ReentrancyGuard,ZamaBscConfig {
    struct Run {
        address maker;
        address first;
        address second;
        uint64 deadline;
        uint64 start;
        uint64 duration;
        uint8 size;
        uint8 votes;
    }
    struct Line {address recipient; euint64 funded; euint64 paid;}
    struct Deposit {address recipient; externalEuint64 input; bytes proof;}
    IMilestoneAsset public immutable asset;
    mapping(bytes32=>Run) public runs;
    mapping(bytes32=>mapping(uint8=>Line)) public lines;
    mapping(bytes32=>bool) private consumed;
    event Reserved(bytes32 indexed key,address indexed maker,bytes32 ref);
    event Vote(bytes32 indexed key,address indexed reviewer,bool yes);
    event Activated(bytes32 indexed key,uint64 start);
    event Settlement(bytes32 indexed key,uint8 indexed index,address indexed payee,bool refund,euint64 moved);

    constructor(IMilestoneAsset token){
        require(block.chainid==31337 || (block.chainid==97 && address(token)==0xbD875FBC6048461f703691793049Da082CeF9e78));
        require(token.decimals()==6);
        asset=token;
    }
    function _independent(address who) private view returns(bool){
        return who!=address(0)&&who!=address(this)&&who!=address(asset)&&who!=msg.sender;
    }
    function reserve(bytes32 ref,address first,address second,uint64 deadline,uint64 start,uint64 duration,
        Deposit[] calldata deposits) external nonReentrant returns(bytes32 key){
        key=keccak256(abi.encode(msg.sender,ref));
        require(ref!=0&&runs[key].maker==address(0));
        require(_independent(first)&&_independent(second)&&first!=second);
        require(deadline>block.timestamp&&deadline<=block.timestamp+1 days);
        require(start==0||(start>=deadline&&start<=block.timestamp+36500 days));
        require(duration>=60&&duration<=3650 days&&deposits.length>0&&deposits.length<=8);
        runs[key]=Run(msg.sender,first,second,deadline,start,duration,uint8(deposits.length),0);
        for(uint8 i;i<deposits.length;i++){
            Deposit calldata d=deposits[i];
            require(_independent(d.recipient)&&d.recipient!=first&&d.recipient!=second);
            for(uint8 j;j<i;j++)require(deposits[j].recipient!=d.recipient);
            bytes32 handle=externalEuint64.unwrap(d.input);
            require(handle!=0&&!consumed[handle]&&d.proof.length>0);
            consumed[handle]=true;
            euint64 requested=FHE.fromExternal(d.input,d.proof);
            FHE.allowTransient(requested,address(asset));
            euint64 actual=asset.confidentialTransferFrom(msg.sender,address(this),requested);
            Line storage line=lines[key][i];
            line.recipient=d.recipient;
            line.funded=actual;
            line.paid=FHE.asEuint64(0);
            FHE.allowThis(actual);
            FHE.allow(actual,msg.sender);
            FHE.allow(actual,d.recipient);
            FHE.allow(actual,first);
            FHE.allow(actual,second);
            _sharePaid(line,msg.sender);
        }
        emit Reserved(key,msg.sender,ref);
    }
    function _sharePaid(Line storage line,address maker) private {
        FHE.allowThis(line.paid);
        FHE.allow(line.paid,maker);
        FHE.allow(line.paid,line.recipient);
    }
    function vote(bytes32 key,bool yes) external nonReentrant {
        Run storage r=runs[key];
        require(block.timestamp<r.deadline&&r.votes!=3);
        require(msg.sender==r.first||msg.sender==r.second);
        uint8 bit=msg.sender==r.first?1:2;
        require(((r.votes&bit)!=0)!=yes);
        r.votes^=bit;
        emit Vote(key,msg.sender,yes);
        if(r.votes==3){
            if(r.start==0)r.start=uint64(block.timestamp);
            emit Activated(key,r.start);
        }
    }
    function claim(bytes32 key,uint8 index) external nonReentrant {
        Run storage r=runs[key];
        require(index<r.size);
        Line storage line=lines[key][index];
        bool refund=r.votes!=3;
        euint64 earned=line.funded;
        if(refund){
            require(block.timestamp>=r.deadline&&msg.sender==r.maker);
        }else{
            require(block.timestamp>r.start&&msg.sender==line.recipient);
            uint256 elapsed=block.timestamp-r.start;
            if(elapsed<r.duration){
                earned=FHE.asEuint64(FHE.div(FHE.mul(FHE.asEuint128(line.funded),uint128(elapsed)),uint128(r.duration)));
            }
        }
        euint64 due=FHE.sub(earned,line.paid);
        FHE.allowTransient(due,address(asset));
        euint64 moved=asset.confidentialTransfer(msg.sender,due);
        line.paid=FHE.add(line.paid,moved);
        _sharePaid(line,r.maker);
        emit Settlement(key,index,msg.sender,refund,moved);
    }
}
