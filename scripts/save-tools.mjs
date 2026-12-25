import {backupSave,exportAlphaWorld,verifyPackage,restoreCopy} from '../lib/alpha-data.js';
const [action,source,dest,...extra]=process.argv.slice(2);
try{
 if(extra.length||!source||(!dest&&action!=='verify')||(dest&&action==='verify'))throw Error('Usage: node scripts/save-tools.mjs backup|export|restore-copy <source> <new-destination> OR verify <package>');
 const fn={backup:backupSave,export:exportAlphaWorld,verify:verifyPackage,'restore-copy':restoreCopy}[action];if(!fn)throw Error('Unknown action.');
 const result=fn(source,dest);console.log(JSON.stringify({kind:result.kind,files:result.files.map(({name,bytes})=>({name,bytes})),verified:action==='verify'||action==='restore-copy'},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
