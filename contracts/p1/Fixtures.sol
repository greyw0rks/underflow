// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
import {UnderflowNext,IConfidentialAsset} from "UnderflowNext.sol";
import {FHE,euint64} from "@fhevm/solidity/lib/FHE.sol";
contract TestAsset is IConfidentialAsset {
    uint64 public cap=type(uint64).max;
    bool public fail;
    mapping(address=>uint256) public payouts;
    function decimals() external pure returns(uint8){return 6;}
    function set(uint64 amount,bool stop) external {cap=amount;fail=stop;}
    function confidentialTransferFrom(address,address,euint64 v) external view returns(euint64){
        require(!fail);return FHE.min(v,FHE.asEuint64(cap));
    }
    function confidentialTransfer(address who,euint64 v) external returns(euint64){
        require(!fail);euint64 n=FHE.min(v,FHE.asEuint64(cap));payouts[who]+=FHE.val(n);return n;
    }
}
contract Receiver {
    bool public received;
    function onERC721Received(address,address,uint id,bytes calldata) external returns(bytes4){
        UnderflowNext s=UnderflowNext(msg.sender);
        require(s.ownerOf(id)==address(this));
        (bool ok,)=msg.sender.call(abi.encodeCall(s.withdraw,(id))); require(!ok);
        (ok,)=msg.sender.call(abi.encodeCall(s.transferFrom,(address(this),address(42),id))); require(!ok);
        received=true;return this.onERC721Received.selector;
    }
}
