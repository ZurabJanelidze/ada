// Immutable first editions. The reviewed source, public manuscript body and
// prepared upload each have their own digest. No verifier is loaded here.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';

export const author='zurabjanelidze';
export const primeId='de85c644-000a-48a6-9ae8-fd5355c46b85';
export const primeBody='5f72623e9cc655e2db9b6104a69e991563d00f32464b3bb6116ded4a848dbb65';
export const programme=new URL('../../RH_Programme/',import.meta.url);
const pathOf=file=>new URL(file,programme);
const throughC='f17f38b946cbacef4d5ab7d2f9111c15a70e13bde2217cbc77ac887d0a5c8aa9';

export function reviewedRH(){
  const editions=[
    {file:'RH_Star_Extension.ada',id:'55c41133-fbb3-41bc-b4a4-1116386b42c2',n:59,release:throughC,
      bodyHash:'8d4617554106555298c4fb25e3123745ff64992c6989f0ade7c5731c5df4ad8e',
      preparedHash:'289ff036b41e8d5218aff6ca87318cfadb7dfa7fccbd77016d9adc0de2eae917',
      digest:'dc2692a176f00bfd2291c0c28f14417e69c62aa8bd2498cdab26e2a8786a6621',
      target:'1.26',name:'From prime sums to the critical line with arbitrary formulators'},
    {file:'RH_Theorem_A.ada',id:'c5436844-a329-4571-b053-1c14b5ea1de6',n:55,release:throughC,
      bodyHash:'ee7cb137b64eddfc71e65c2f8eb94f356222c2984bb6e1ee8b4f269bad3939b7',
      preparedHash:'98c6031aa7a80109453922344dc040048c9503a932ad12009ef3728098b1712f',
      linkedDigest:'5b8774184b104f3dc4fcb0e826df609602657b282999fa7fe99b7369e957917e',
      digest:'9cd8858258212de7109a3001d42f65db581982ba6871b502224c994614a4213d',
      target:'1.65',name:'The star reduction with arbitrary formulators'}
  ];
  // A folder prepared for the first batch can still be checked on its own.
  if(existsSync(pathOf('RH_Theorem_B.ada')))editions.push({
    file:'RH_Theorem_B.ada',id:'05c37d4f-e2b1-4a9a-a4fe-bf1f513e8910',n:75,release:throughC,
    bodyHash:'ac88ca57de496cd7c2f736f7d4a4ea990bb5f7768d7965761fd78fc549a4ad06',
    preparedHash:'3bee5d14d0983dbe48dbf9fa60ca7af4d0dd3e4e924ca49021f7865ec05ff82b',
    digest:'78b4571c7c6594466e817829b21cc880ca6caf34e70828248dddd187d021cfd9',
    linkedDigest:'61b79651dfd3abf07c2d544dbcb0e547c8e54797ebd4d6b7073a1e76c22108f3',
    target:'1.66',name:'The reduction through Theorem A with arbitrary formulators'
  });
  if(existsSync(pathOf('RH_Theorem_C.ada'))){
    assert(editions.length===3,'Theorem C needs its reviewed predecessor RH_Theorem_B.ada.');
    editions.push({
      file:'RH_Theorem_C.ada',id:'9413fd1d-3485-4683-9aaa-49184a313f14',n:84,release:throughC,
      bodyHash:'b0867f968673eb462c957dd440b9c9a10aa2a6454c6188f90e8d0763e2ed513c',
      preparedHash:'31cf1b6f7a05312b15e101822a0123f5d0141924b2ce0e3aca40aec1a655a747',
      digest:'c6f254c72b94637fc0d5b0ce8cb0880ebfefd00266790b5f5d6222709ab49a5d',
      target:'1.88',name:'The reduction through Theorem B with arbitrary formulators'
    });
  }
  if(existsSync(pathOf('RH_Good_Twists.ada'))){
    assert(editions.length===4,'RH_Good_Twists.ada needs its reviewed predecessor RH_Theorem_C.ada.');
    editions.push({
      file:'RH_Good_Twists.ada',id:'5a62d870-6cd6-4342-addf-191dddff3aea',n:101,
      release:'29970125212aed828d9720b30f28abb4f2f6e9fbc6258489874cb293584afe30',
      bodyHash:'1385f703e77c910962415cb5b5afd14298b104b9a0bc6ea47d66c59a28715cad',
      preparedHash:'3fc952e75ea4ed63e91dc80a71a5a043469c4a15269e5be63bbd4846543ad2c3',
      digest:'e7665696bd9f8e370204d86a61581dd7bb09cf0cb21d3ef4d3ee6625510d3b1c',
      target:'1.105',name:'The reduction through Theorem C with arbitrary formulators'
    });
  }
  if(existsSync(pathOf('RH_Few_Congruences.ada'))){
    assert(editions.length===5,'RH_Few_Congruences.ada needs its reviewed predecessor RH_Good_Twists.ada.');
    editions.push({
      file:'RH_Few_Congruences.ada',id:'a1997885-91ea-44b8-bbae-1ef8875e7957',n:141,
      release:'29970125212aed828d9720b30f28abb4f2f6e9fbc6258489874cb293584afe30',
      bodyHash:'c14d595275f0dd4404c202f7026bc2afc8d9b363908e77d9573506183f44b7a4',
      preparedHash:'6704889fa9e7361933c5316c0d5656a0c4e758f1e38e6974cb66c21861361289',
      digest:'8c048467a04d40e27beb302a4463d78543ba0c341f5c09701b572aadd7d86c09',
      target:'1.127',name:'The reduction through single lifts at good twists with arbitrary formulators'
    });
  }
  if(existsSync(pathOf('RH_Selmer_Twisting.ada'))){
    assert(editions.length===6,'RH_Selmer_Twisting.ada needs its reviewed predecessor RH_Few_Congruences.ada.');
    editions.push({
      file:'RH_Selmer_Twisting.ada',id:'eeb5d835-1f99-41a5-b2bd-711d95a96fd0',n:174,
      release:'29970125212aed828d9720b30f28abb4f2f6e9fbc6258489874cb293584afe30',
      bodyHash:'d767c439a5c9551c18a836448c49d531e460af2bb6d8a7dd8fa6b040970ed9e8',
      preparedHash:'131ac64dffa48a75c43c64e6260e4fbe5ebca29ec8d7aefdf0670afa69c018a5',
      digest:'e00b9a27dff9cc3dd34c4e4410ec2a8e6b15ed51ff4f811a53f3e80ddc868537',
      target:'1.172',name:'The reduction through twists with few congruences with arbitrary formulators'
    });
  }
  return editions;
}
