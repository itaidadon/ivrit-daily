import type { Gloss } from './aleph'

// "5 more words": optional extra words at the end of a letter lesson, for learners who want more practice (Itai,
// 2026-12-14). Each word uses only letters and vowel signs taught by the end of its lesson (track.test.ts checks).
// Lessons 1 and 2 have fewer: few real words can be spelled with their letters. hint marks a non-final stress.

export type BonusWord = { word: string; meaning: Gloss; hint?: string }

const w = (word: string, en: string, fr: string, es: string, hint?: string): BonusWord => ({ word, meaning: { en, fr, es }, hint })

export const BONUS_WORDS: Record<string, BonusWord[]> = {
  L1: [w('שָׁלוֹשׁ', 'three', 'trois', 'tres'), w('שׁוֹם', 'garlic', 'ail', 'ajo')],
  L2: [w('דּוֹדָה', 'aunt', 'tante', 'tía', 'DO-da'), w('דָּם', 'blood', 'sang', 'sangre'), w('הַדּוֹד', 'the uncle', 'l’oncle', 'el tío')],
  L3: [w('שֵׁם', 'name', 'nom', 'nombre'), w('הֵם', 'they (men)', 'ils', 'ellos'), w('לֵב', 'heart', 'cœur', 'corazón'), w('אוֹהֵב', 'loves (he)', 'aime (il)', 'ama (él)'), w('בָּא', 'comes (he)', 'vient (il)', 'viene (él)')],
  L4: [w('מַיִם', 'water', 'eau', 'agua', 'MA-yim'), w('יָם', 'sea', 'mer', 'mar'), w('יַיִן', 'wine', 'vin', 'vino', 'YA-yin'), w('בֵּן', 'son', 'fils', 'hijo'), w('שָׁנָה', 'year', 'année', 'año')],
  L5: [w('רֹאשׁ', 'head', 'tête', 'cabeza'), w('קוֹל', 'voice', 'voix', 'voz'), w('אוֹר', 'light', 'lumière', 'luz'), w('מָקוֹם', 'place', 'endroit', 'lugar'), w('יָרֹק', 'green', 'vert', 'verde')],
  L6: [w('כֶּלֶב', 'dog', 'chien', 'perro', 'KE-lev'), w('חָלָב', 'milk', 'lait', 'leche'), w('יֶלֶד', 'boy, child', 'garçon, enfant', 'niño'), w('אֹכֶל', 'food', 'nourriture', 'comida', 'O-khel'), w('חָכָם', 'wise', 'sage', 'sabio')],
  L7: [w('סַבְתָּא', 'grandma', 'grand-mère', 'abuela', 'SAV-ta'), w('זֹאת', 'this (feminine)', 'celle-ci', 'esta'), w('טוֹבָה', 'a favour', 'un service', 'un favor', 'to-VA'), w('חָזָק', 'strong', 'fort', 'fuerte'), w('זְמַן', 'time', 'temps', 'tiempo')],
  L8: [w('עֶרֶב', 'evening', 'soir', 'tarde, noche', 'E-rev'), w('טָעִים', 'tasty', 'délicieux', 'rico', 'ta-IM'), w('גְּלִידָה', 'ice cream', 'glace', 'helado'), w('עַכְשָׁו', 'now', 'maintenant', 'ahora'), w('גַּן', 'garden', 'jardin', 'jardín')],
  L9: [w('סֵפֶר', 'book', 'livre', 'libro', 'SE-fer'), w('כֶּסֶף', 'money', 'argent', 'dinero', 'KE-sef'), w('צִפּוֹר', 'bird', 'oiseau', 'pájaro'), w('פִּתָּה', 'pita', 'pita', 'pita', 'PI-ta'), w('חֵצִי', 'half', 'moitié', 'mitad')],
  L10: [w('שִׂמְחָה', 'joy', 'joie', 'alegría'), w('אוּלַי', 'maybe', 'peut-être', 'quizás'), w('שׁוּק', 'market', 'marché', 'mercado'), w('שָׂדֶה', 'field', 'champ', 'campo'), w('מוּכָן', 'ready (he)', 'prêt', 'listo')],
  L11: [w('חֻלְצָה', 'shirt', 'chemise', 'camisa'), w('סֻכָּה', 'sukkah (festival hut)', 'souccah (cabane de fête)', 'sucá (cabaña de la fiesta)'), w('אֻלְפָּן', 'ulpan (Hebrew school)', 'oulpan (école d’hébreu)', 'ulpán (escuela de hebreo)'), w('כֻּלָּם', 'everyone', 'tout le monde', 'todos'), w('קֻפְסָה', 'box', 'boîte', 'caja')],
  L12: [w('לַיְלָה טוֹב', 'good night', 'bonne nuit', 'buenas noches', 'LAI-la'), w('עֶרֶב טוֹב', 'good evening', 'bonsoir', 'buenas tardes', 'E-rev'), w('מַה נִּשְׁמָע', 'what’s up?', 'quoi de neuf ?', '¿qué tal?'), w('בֹּקֶר אוֹר', 'good morning (the reply)', 'bonjour (la réponse)', 'buenos días (la respuesta)', 'BO-ker'), w('לְהִתְרָאוֹת', 'see you', 'à bientôt', 'hasta luego')],
}
