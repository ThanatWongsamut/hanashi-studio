// Starter teaching lists. Grammar, idioms and spoken difficulty still need listening tests.
const n5 =
  '一二三四五六七八九十百千万上下左右中外大小日本人男女子父母友先生学校年月火水木金土曜日今毎何時分半午前後朝昼夜週来行帰見聞話言読書食飲買休立入出長高安多少古新名白雨天気山川田空電車駅店東西南北口目手足円国会社本語';
const n4 =
  '思作料理好楽持待歩走使帰着住始終開閉知色春夏秋冬花雪風海魚鳥犬青赤黒道町家屋近遠映画写真音歌旅通私自切紙時計心親兄姉弟妹病院仕事件物別教習勉強会場地図館茶飯肉味英漢字文同明暗早起寝元体悪正止動貸借忘集送朝';
export const allowed = (level: 'N4' | 'N5') => [...new Set(n5 + (level === 'N4' ? n4 : ''))].join('');
