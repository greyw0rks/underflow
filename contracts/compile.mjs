import solc from 'solc';
import {readFileSync,writeFileSync} from 'node:fs';
const read = path => readFileSync(path,'utf8');
const result = JSON.parse(solc.compile(JSON.stringify({
  language:'Solidity', sources:{'Underflow.sol':{content:read('contracts/Underflow.sol')}},
  settings:{optimizer:{enabled:true,runs:200},viaIR:true,evmVersion:'cancun',
    outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}
}),{import:path=>({contents:read('node_modules/'+path)})}));
for (const issue of result.errors??[]) console.error(issue.formattedMessage);
if(result.errors?.some(e=>e.severity==='error')) process.exit(1);
const {abi,evm}=result.contracts['Underflow.sol'].Underflow;
writeFileSync('contracts/Underflow.json',JSON.stringify({abi,bytecode:'0x'+evm.bytecode.object}));
console.log('Creation bytecode',evm.bytecode.object.length/2,'bytes');
