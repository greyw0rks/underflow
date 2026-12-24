import {createPublicClient,http,parseAbi} from 'viem';
import {bscTestnet,sepolia} from 'viem/chains';
import {createFhevmClient,setFhevmRuntimeConfig} from '@fhevm/sdk/viem';
import * as chains from '@fhevm/sdk/chains';
const client=createPublicClient({chain:bscTestnet,transport:http(process.env.BSC_TESTNET_RPC_URL)});
const verifier=createPublicClient({chain:sepolia,transport:http('https://ethereum-sepolia-rpc.publicnode.com')});
setFhevmRuntimeConfig({singleThread:true,wasmAssetLoadMode:'embedded-base64'});
const fhe=createFhevmClient({chain:chains.bscTestnet,publicClient:client,options:{keyVerification:{chain:chains.sepolia,client:verifier}}});
try{
 const {encryptedValue,inputProof}=await fhe.encryptValue({contractAddress:process.env.NEXT_PUBLIC_UNDERFLOW_ADDRESS || process.env.NEXT_PUBLIC_ERC7984_ADDRESS,userAddress:'0x0000000000000000000000000000000000000001',value:{type:'uint64',value:1n}});
 console.log('Encryption proof OK',encryptedValue.length,inputProof.length);
}catch(e){console.error(e.message.slice(0,400),e.cause?.message?.slice(0,200));process.exitCode=1}
