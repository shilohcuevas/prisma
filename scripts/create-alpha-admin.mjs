// Offline, fresh save only. No password in arguments, logs, or shell history.
import {createInterface} from 'node:readline';
import {Writable} from 'node:stream';
import {createFirstAdmin} from '../lib/alpha-data.js';
const [dir,username,...extra]=process.argv.slice(2);
if(!dir||!username||extra.length||!process.stdin.isTTY){console.error('Usage (interactive terminal, server stopped): node scripts/create-alpha-admin.mjs <fresh-save-directory> <username>');process.exit(1);}
const muted=new Writable({write(_chunk,_encoding,cb){cb();}});
const rl=createInterface({input:process.stdin,output:muted,terminal:true});
const ask=label=>new Promise(resolve=>{process.stdout.write(label);rl.question('',answer=>{process.stdout.write('\n');resolve(answer);});});
try{
 const password=await ask('New admin password (hidden): '),repeat=await ask('Confirm password (hidden): ');
 if(password!==repeat)throw Error('Passwords do not match.');
 const account=createFirstAdmin(dir,username,password);console.log('Created fresh administrator: '+account.username);
}catch(e){console.error(e.message);process.exitCode=1;}finally{rl.close();}
