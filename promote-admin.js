// Run only while the Prisma server is stopped. No web-based bootstrap route exists.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const dataDir=process.env.PRISMA_DATA_DIR||path.join(root,'data','prisma');
const file=path.join(dataDir,'accounts.json');
const username=process.argv[2];
if(!username){console.error('Usage: node promote-admin.js YOUR_EXISTING_USERNAME');process.exit(1);}
if(!fs.existsSync(file)){console.error('No accounts.json found in',dataDir);process.exit(1);}
let accounts;
try{accounts=JSON.parse(fs.readFileSync(file,'utf8'));}catch(e){console.error('Cannot read accounts:',e.message);process.exit(1);}
if(Object.values(accounts).some(a=>a.role==='admin')){console.error('An administrator already exists; refusing bootstrap.');process.exit(1);}
const matches=Object.values(accounts).filter(a=>a.username?.toLowerCase()===username.toLowerCase());
if(matches.length!==1){console.error('Exactly one existing account must match that username.');process.exit(1);}
const account=matches[0];
account.role='admin';
const backup=file+'.pre-admin-backup';
if(fs.existsSync(backup)){console.error('Backup already exists:',backup,'; refusing to overwrite.');process.exit(1);}
fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL);
const tmp=file+'.admin.tmp';
fs.writeFileSync(tmp,JSON.stringify(accounts,null,2),{mode:0o600});
fs.renameSync(tmp,file);
console.log('Promoted existing account:',account.username,'('+account.id+')');
console.log('Backup:',backup);
