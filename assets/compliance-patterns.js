/* Shared wording patterns for the compliance gate, its tests and the scheduling dashboard (browser + Node). */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BravasCompliance=api;})(typeof self!=='undefined'?self:this,function(){
'use strict';
/* Wording that must never appear in public files unless a reviewed, approved record exists elsewhere. */
const BLOCK=[
 ['two-for-one / 2-for-1',/\b(two|2)[\s-]*(for|4)[\s-]*(one|1)\b/i],
 ['buy-one-get-one',/\bbogo\b|\bb1g1\b|buy[\s-]*(one|1)[\s,-]*get[\s-]*(one|1)/i],
 ['happy hour',/happy[\s-]*hour/i],
 ['drink price (price first)',/\$\s?\d+(?:\.\d{2})?\s*(?:\w+\s){0,2}(?:shots?|beers?|drinks?|vodka|tequila|whiske?y|margaritas?|cocktails?|pitchers?|wells?|domestics?|mimosas?|bottles?|wine|henny|hennessy|don\b|patron|crown)/i],
 ['drink price (drink first)',/\b(?:shots?|beers?|vodka|tequila|whiske?y|margaritas?|cocktails?|pitchers?|domestics?|mimosas?|wine|henny|hennessy|house)\b[^.\n]{0,24}\$\s?\d+/i],
 ['drink special / deal / discount',/\b(?:drink|liquor|beer|shot|bottle|alcohol)\s*(?:special|deal|discount|promo|promotion)s?\b|\b(?:special|deal|discount|promo|promotion)s?\s+on\s+(?:drinks?|shots?|beer|liquor|bottles?)\b/i],
 ['free alcohol',/\bfree\s+(?:drinks?|shots?|beer|cocktails?|champagne|bottles?|alcohol|liquor|margaritas?|wine|mimosas?)\b/i],
 ['unlimited / bottomless drinks',/\b(?:unlimited|bottomless)\s+(?:drinks?|mimosas?|champagne|beer|liquor|cocktails?)\b/i],
 ['drink or alcohol package',/\b(?:drink|alcohol|liquor|bottle)\s+packages?\b/i],
 ['house liquor special',/\bhouse\s+(?:vodka|tequila|liquor|whiske?y)\b/i],
 ['half-price drinks',/\bhalf[\s-]*(?:price|off)\b[^.\n]{0,25}(?:drinks?|beer|shots?|bottles?|wine|liquor)/i],
 ['$2 Tuesday wording',/\$\s?2\s*tuesday/i]
];
/* Worth a person's eyes, not blocking. */
const REVIEW=[
 ['bottle service wording',/bottle service|booths?\s*(?:&|and)\s*bottles?/i],
 ['generic drink wording',/\bgood\s+drinks\b|\beat[\s,.·•-]+drink\b/i],
 ['cocktail wording',/\bcocktails?\b/i]
];


/* Returns {block:[labels], review:[labels]} for a piece of public text. */
function scan(text){const t=String(text||'');return {block:BLOCK.filter(([,re])=>re.test(t)).map(x=>x[0]),review:REVIEW.filter(([,re])=>re.test(t)).map(x=>x[0])};}
return {BLOCK,REVIEW,scan};
});
