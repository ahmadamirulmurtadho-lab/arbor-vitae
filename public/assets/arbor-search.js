(() => {
  'use strict';
  const fold=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('id').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function similar(a,b){
    if(a.length<4||Math.abs(a.length-b.length)>1)return false;
    let i=0,j=0,errors=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++errors>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}return errors+(a.length-i)+(b.length-j)<=1;
  }
  function match(query,{title='',categories=[],description=''}={}){
    const q=fold(query);if(!q)return {score:1,field:'all'};
    const words=q.split(' '),fields=[['title',fold(title),300],['category',fold(categories.join(' ')),200],['description',fold(description),100]];
    for(const [field,value,score] of fields){if(value.includes(q))return {score:score+20,field};if(words.every(w=>value.includes(w)))return {score,field};}
    const available=fields.map(([,value])=>value.split(' ')).flat();
    return words.every(word=>available.some(candidate=>candidate===word||similar(word,candidate)))?{score:50,field:'similar'}:{score:0,field:'none'};
  }
  globalThis.ArborSearch=Object.freeze({match});
})();
