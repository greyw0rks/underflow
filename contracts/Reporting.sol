// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FHE,euint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

// A fresh principal per immutable selection. It never holds or approves funds.
contract ReportScope is ZamaBscConfig {
    address private immutable issuer;
    address private immutable auditor;
    constructor(address reader,uint64 until) {
        issuer=msg.sender;
        auditor=reader;
        FHE.delegateUserDecryption(reader,msg.sender,until);
    }
    function revoke() external {
        require(msg.sender==issuer);
        FHE.revokeUserDecryptionDelegation(auditor,issuer);
    }
}

abstract contract Reporting {
    struct Payment {uint256 stream; uint64 at; uint64 height; bool refund; address payee; euint64 amount;}
    struct Grant {address sender; address reader; address scope; uint64 created; uint64 until; uint64 revoked; uint64 since; uint64 through;}
    mapping(uint256=>Payment) public payments;
    mapping(uint256=>Grant) public grants;
    mapping(uint256=>uint256[]) private selection;
    uint256 public paymentCount;
    uint256 public grantCount;
    event Recorded(uint256 indexed payment,uint256 indexed stream);
    event Granted(uint256 indexed id,address indexed sender,address indexed reader);
    event Revoked(uint256 indexed id);
    function _sender(uint256 stream) internal view virtual returns(address);
    function _record(uint256 stream,address payee,bool refund,euint64 moved) internal {
        // Independent reporting ciphertext, never a balance or stream handle.
        euint64 copy=FHE.add(moved,uint64(0));
        FHE.allowThis(copy);
        FHE.allow(copy,_sender(stream));
        payments[++paymentCount]=Payment(stream,uint64(block.timestamp),uint64(block.number),refund,payee,copy);
        emit Recorded(paymentCount,stream);
    }
    function selectedPayments(uint256 id) external view returns(uint256[] memory){return selection[id];}
    function grant(address reader,uint64 since,uint64 through,uint64 until,uint256[] calldata ids) external returns(uint256 id){
        require(reader!=address(0)&&reader!=msg.sender&&reader!=address(this));
        require(until>block.timestamp&&since<=through&&ids.length>0&&ids.length<=20);
        ReportScope scope=new ReportScope(reader,until);
        id=++grantCount;
        grants[id]=Grant(msg.sender,reader,address(scope),uint64(block.timestamp),until,0,since,through);
        for(uint256 i=0;i<ids.length;++i){
            require(ids[i]>0&&ids[i]<=paymentCount&&(i==0||ids[i]>ids[i-1]));
            Payment storage p=payments[ids[i]];
            require(_sender(p.stream)==msg.sender&&p.at>=since&&p.at<=through);
            selection[id].push(ids[i]);
            FHE.allow(p.amount,address(scope));
        }
        emit Granted(id,msg.sender,reader);
    }
    function revoke(uint256 id) external {
        Grant storage g=grants[id];
        require(g.sender==msg.sender&&g.revoked==0&&block.timestamp<g.until);
        g.revoked=uint64(block.timestamp);
        ReportScope(g.scope).revoke();
        emit Revoked(id);
    }
}
