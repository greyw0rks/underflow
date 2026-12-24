import {createWalletClient,createPublicClient,http,parseAbi,formatEther,encodeDeployData,getAddress,getContractAddress} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {bscTestnet} from 'viem/chains';
import {bscTestnet as host} from '@fhevm/sdk/chains';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import artifact from './Underflow.json' with {type:'json'};

const {BSC_TESTNET_RPC_URL:url,NEXT_PUBLIC_ERC7984_ADDRESS:token}=process.env;
if(!url||token!=='0xbD875FBC6048461f703691793049Da082CeF9e78') throw Error('Expected official BSC testnet cUSDCMock');
const transport=http(url,{retryCount:1,timeout:12000});
const client=createPublicClient({chain:bscTestnet,transport});
if(await client.getChainId()!==97) throw Error('Expected BSC testnet');
const abi=parseAbi(['function decimals() view returns (uint8)','function symbol() view returns (string)','function underlying() view returns (address)','function rate() view returns (uint256)','function asset() view returns (address)']);
const read=(address,functionName)=>client.readContract({address,abi,functionName});
const underlying='0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC';
const deployer=getAddress(readFileSync('.local/deployer.address','utf8').trim());
const [symbol,decimals,asset,rate,balance,price,nonce]=await Promise.all([
  read(token,'symbol'),read(token,'decimals'),read(token,'underlying'),read(token,'rate'),
  client.getBalance({address:deployer}),client.getGasPrice(),client.getTransactionCount({address:deployer,blockTag:'pending'})]);
if(symbol!=='cUSDCMock'||decimals!==6||asset!==underlying||rate!==1n)throw Error('Unexpected token configuration');
await Promise.all([...Object.values(host.fhevm.contracts).map(c=>c.address),'0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08'].map(async address=>{
  if(!(await client.getCode({address})))throw Error('Missing Zama contract '+address);
}));
console.log('Chain 97 · Zama contracts present ·',symbol,decimals,'decimals · rate',String(rate));
console.log('Deployer',deployer,'balance',formatEther(balance),'tBNB');
const marker='.local/deployment.hash';
if(existsSync(marker) && process.env.NEXT_PUBLIC_UNDERFLOW_ADDRESS) {
  await import('./verify-bsc.mjs');
  process.exit(0);
}
let hash=existsSync(marker)?readFileSync(marker,'utf8').trim():undefined;
if(!hash){
  if(process.env.NEXT_PUBLIC_UNDERFLOW_ADDRESS || nonce!==0)throw Error('Existing address or transaction detected. Inspect before deploying.');
  const data=encodeDeployData({...artifact,args:[token]});
  const estimate=await client.estimateGas({account:deployer,data});
  const gas=estimate*12n/10n;
  console.log('Estimated gas',String(estimate),'budget',formatEther(gas*price),'tBNB');
  console.log('Predicted contract (not deployed)',getContractAddress({from:deployer,nonce:0n}));
  if(!process.argv.includes('--broadcast'))process.exit(0);
  if(balance<gas*price||gas*price>1000000000000000n)throw Error('Insufficient gas balance or cost above 0.001 tBNB cap.');
  const account=privateKeyToAccount(readFileSync('.local/deployer.key','utf8').trim());
  if(account.address!==deployer)throw Error('Signer mismatch');
  const wallet=createWalletClient({chain:bscTestnet,transport,account});
  hash=await wallet.sendTransaction({data,nonce,gas,gasPrice:price,type:'legacy'});
  writeFileSync(marker,hash,{flag:'wx',mode:0o600});
}
const receipt=await client.waitForTransactionReceipt({hash,confirmations:3});
const address=receipt.contractAddress;
if(receipt.status!=='success'||!address||receipt.from.toLowerCase()!==deployer.toLowerCase()||
  await read(address,'asset')!==token) throw Error('Deployment verification failed');
const env=readFileSync('.env.local','utf8');
writeFileSync('.env.local',env.replace(/^NEXT_PUBLIC_UNDERFLOW_ADDRESS=.*$/m,'NEXT_PUBLIC_UNDERFLOW_ADDRESS='+address));
const config=readFileSync('contracts/goldsky-bsc.yaml','utf8').replaceAll('REPLACE_TOKEN',token).replaceAll('REPLACE_V2','0xe2ba6f6dc8b92ee20467455e0753678acb4d05b2').replaceAll('REPLACE_ESCROW',address).replace('start_at: latest','start_at: "'+receipt.blockNumber+'"');
writeFileSync('.local/goldsky-bsc.yaml',config);
console.log('Confirmed https://testnet.bscscan.com/address/'+address,'block',receipt.blockNumber);
