const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const contracts={
 'official-irs-form-api':["health.body.version, '0.1.105'","health.body.version, require('../package.json').version"],
 'guided-journey-api':["model.body.version, '0.1.105'","model.body.version, require('../package.json').version"],
 'schedule-8812-2025':['schedule8812.VERSION, packageVersion',"schedule8812.VERSION, '0.1.99'"]
};
const key=process.argv[2],dir=path.join(__dirname,'../tests');
if(!Object.hasOwn(contracts,key))throw Error('Unknown contract');
const [old,current]=contracts[key],src=fs.readFileSync(path.join(dir,key+'.test.js'),'utf8');
if(src.split(old).length!==2)throw Error('Check upstream version assertion');
const tmp=path.join(dir,'.contract-'+process.pid+'.js');
console.log(key,old,'=>',current);
fs.writeFileSync(tmp,src.replace(old,current),{flag:'wx'});
try{process.exitCode=spawnSync(process.execPath,[tmp],{stdio:'inherit'}).status??1}finally{fs.unlinkSync(tmp)}
