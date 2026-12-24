import assert from 'node:assert/strict';
import solc from 'solc';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(path,'utf8');
assert.match(solc.version(),/^0\.8\.28\+/);
for(const name of ['Underflow','UnderflowV2','UnderflowNext']){
 const file=name+'.sol';
 const input={language:'Solidity',sources:{[file]:{content:read('contracts/'+file)}},settings:{
   optimizer:{enabled:true,runs:200},viaIR:true,evmVersion:'cancun',
   outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}};
 const output=JSON.parse(solc.compile(JSON.stringify(input),{import:path=>({contents:read((path==='Reporting.sol'?'contracts/':'node_modules/')+path)})}));
 for(const issue of output.errors??[]) console.error(issue.formattedMessage);
 assert(!output.errors?.some(issue=>issue.severity==='error'));
 const {abi,evm}=output.contracts[file][name];
 const bytes=evm.deployedBytecode.object.length/2;
 assert(bytes<=24576);
 if(name!=='UnderflowNext'){
   const artifact=JSON.parse(read('contracts/'+name+'.json'));
   assert.equal('0x'+evm.bytecode.object,artifact.bytecode);
   assert.deepEqual(abi,artifact.abi);
 }
 console.log(name,bytes,'runtime bytes',name==='UnderflowNext'?'local candidate':'artifact match');
}
