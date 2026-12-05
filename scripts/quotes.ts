import {writeFile} from 'node:fs/promises';
import {readLiveQuotes} from '../src/adapters/uniswap';
const r=await readLiveQuotes();await writeFile('evidence/live-quotes.json',JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r,null,2));
