export const defaults = [
  ['town', 'Town or city', 'UK towns and cities by default. The worldwide option adds towns and cities abroad. Fictional places and neighbourhoods are excluded.'],
  ['county', 'UK county', 'English ceremonial counties, Welsh preserved counties, Scottish lieutenancy areas and the six traditional Northern Irish counties. Historic-only English, Welsh and Scottish counties are excluded.'],
  ['country', 'Country', 'UN member and observer states, plus England, Scotland, Wales and Northern Ireland. Dependencies and former countries are excluded.'],
  ['river', 'River', 'Named rivers worldwide. An optional “River” prefix or suffix does not change the starting letter.'],
  ['plant', 'Plant', 'Recognised plant names, including trees, shrubs and herbs.'],
  ['flower', 'Flower', 'Recognisable flowering plants and established flower names.'],
  ['fruit', 'Fruit', 'Fruit as used in the kitchen.'],
  ['vegetable', 'Vegetable', 'Vegetables as used in the kitchen, including familiar edible roots and greens.'],
  ['bible', 'Bible character', 'Named individuals in the Bible, including established spellings across English translations.'],
  ['aquatic', 'Aquatic animal', 'Freshwater and marine animals, including fish, aquatic mammals and crustaceans.'],
  ['animal', 'Animal', 'Recognised non-human animals. A species already used in another category cannot score again.'],
  ['bird', 'Bird', 'Recognised bird names, including established common names.'],
  ['household', 'Household item', 'Physical items commonly found in or around the home.'],
  ['boy', "Boy’s name", 'Attested given names, including unisex and regional names.'],
  ['girl', "Girl’s name", 'Attested given names, including unisex and regional names.'],
  ['occupation', 'Occupation', 'Recognised professions, trades and job titles.'],
  ['colour', 'Colour', 'Established colour names, including British and American variants.'],
  ['sport', 'Sport', 'Recognised sports and established sporting disciplines.'],
  ['car', 'Car manufacturer', 'Current and historic car makers and marques. Individual models are excluded.'],
  ['instrument', 'Musical instrument', 'Recognised acoustic and electronic musical instruments.'],
].map(([id, label, policy]) => ({ id, label, policy, enabled: true }))

export function normalize(value, category) {
  let text = value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim()
    .replace(/[’‘'.]/g, '').replace(/[‐‑–—-]/g, ' ').replace(/\s+/g, ' ')
    .replace(/^saint /, 'st ')
  if (category === 'river') text = text.replace(/^river /, '').replace(/ river$/, '')
  return text
}

export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
