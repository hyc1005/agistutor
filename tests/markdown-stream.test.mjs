import {test} from 'node:test';
import assert from 'node:assert/strict';
import {examples} from '../src/agent/ui/reply-examples.ts';
import {parseMarkdownBlocks} from '../src/agent/ui/markdown-blocks.ts';

test('all replay prefixes consume input even when a formula fence is incomplete',()=>{
  for(const source of Object.values(examples)){
    for(let n=1;n<=source.length;n++){
      const prefix=source.slice(0,n);
      const blocks=parseMarkdownBlocks(prefix);
      assert.ok(blocks.length<=prefix.split('\n').length);
      assert.ok(blocks.every(b=>b.type!=='paragraph'||b.text.length>0));
    }
  }
});
test('formula streaming preserves the unfinished text, then recognizes math and subsequent blocks',()=>{
  const partial='$$A_{x}';
  assert.deepEqual(parseMarkdownBlocks(partial),[{type:'paragraph',text:partial}]);
  const blocks=parseMarkdownBlocks(partial+'$$\n\n| X | Y |\n| --- | --- |\n| 1 | 2 |');
  assert.deepEqual(blocks.map(b=>b.type),['formula','table']);
  assert.equal(blocks[0].text,'A_{x}');
});
