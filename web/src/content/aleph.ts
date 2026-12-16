// Aleph, the free starter track for complete beginners (spec: "Starter track for complete beginners (Aleph)").
// Phase 1 teaches the letters and vowels in 12 lessons, phase 2 the survival core in 15 units.
// Lessons without steps yet are listed so the track can show what comes next; they unlock as content ships.

import { BONUS_WORDS, type BonusWord } from './alephBonus'
import { CORE, type CoreUnit, type Scene } from './alephCore'

export type Gloss = { en: string; fr: string; es: string }

export type AlephStep =
  /** Meet a letter: shape, name and sound, then example syllables using only vowels already taught. */
  | { kind: 'meet'; letter: string; final?: string; name: string; sound: string; syllables: string[]; note?: Gloss }
  /** Meet a vowel sign (or, with sign: true, another mark such as the dagesh), shown on letters already learned. */
  | { kind: 'vowel'; mark: string; name: string; sound: string; syllables: string[]; note?: Gloss; sign?: boolean }
  /** Read a real word made only of letters met so far. */
  | { kind: 'read'; word: string; meaning: Gloss; hint?: string }
  /** Pick the word that sounds like the transliteration shown. */
  | { kind: 'pick'; answer: string; options: string[]; hint?: string }
  /** End of the lesson: the word the learner can now read. */
  | { kind: 'done'; word: string; meaning: Gloss }
  // The kinds below are generated from the lesson (lib/lessonPlan.ts), not written by hand.
  /** Watch a cursive letter being written, then trace it with a finger (stroke order and direction checked). */
  | { kind: 'write'; letter: string; name: string; final?: boolean }
  /** Find the printed letter for a sound (or, for silent letters and letters with two sounds, its name). */
  | { kind: 'hear'; letter: string; prompt: { sound?: string; name: string }; options: string[] }
  /** Pick what a word means. */
  | { kind: 'match'; word: string; hint?: string; meaning: Gloss; options: Gloss[] }
  /** Build a word from its letters (each with its vowel), in reading order. */
  | { kind: 'build'; word: string; hint?: string; meaning: Gloss; tiles: string[] }
  /** Phase 2: meet a core word or phrase (Hebrew, transliteration, meaning, audio). */
  | { kind: 'word'; word: string; hint?: string; meaning: Gloss }
  /** Phase 2: the unit's scene, a short dialogue voiced by two speakers with karaoke highlighting. */
  | { kind: 'scene'; scene: Scene }
  /** Phase 2: Say it back on a few lines of the scene (by index), skippable. */
  | { kind: 'say'; scene: Scene; lines: number[] }

export interface AlephLesson {
  id: string
  phase: 1 | 2
  /** Position in its phase, from 1. */
  n: number
  title: Gloss
  /** Phase 1: the letters (base and final forms) this lesson teaches. A lesson only uses letters listed here or in
   *  an earlier lesson, and vowel signs taught in an earlier step (both enforced by track.test.ts). */
  letters?: string[]
  steps: AlephStep[]
  /** Optional "5 more words" offered at the end of the lesson. */
  bonus?: BonusWord[]
  /** Phase 2: the unit's core words and scene (content/alephCore.ts); its steps are planned from them. */
  core?: CoreUnit
}

const L = (n: number, letters: string[], title: Gloss, steps: AlephStep[] = []): AlephLesson => ({ id: `L${n}`, phase: 1, n, title, letters, steps, bonus: BONUS_WORDS[`L${n}`] })
const U = (n: number, title: Gloss): AlephLesson => ({ id: `U${n}`, phase: 2, n, title, steps: [], core: CORE[`U${n}`] })

export const LETTER_LESSONS: AlephLesson[] = [
  L(1, ['ש', 'ל', 'ו', 'מ', 'ם', 'ה'], { en: 'Your first word: shalom', fr: 'Votre premier mot : shalom', es: 'Tu primera palabra: shalom' }, [
    { kind: 'meet', letter: 'שׁ', name: 'Shin', sound: 'sh', syllables: [], note: { en: 'The dot on the top right makes it "sh".', fr: 'Le point en haut à droite donne le son « ch ».', es: 'El punto arriba a la derecha suena "sh".' } },
    { kind: 'vowel', mark: 'ָ', name: 'Kamatz', sound: 'a', syllables: ['שָׁ'], note: { en: 'Hebrew writes most vowels as small marks. A small T under the letter says "a", as in "father". A vowel under a letter is said right after that letter, as if it came next: shin + kamatz = "sha". Tap the letter to hear it.', fr: 'L’hébreu écrit la plupart des voyelles avec de petits signes. Un petit T sous la lettre se lit « a », comme dans « papa ». Une voyelle sous une lettre se prononce juste après cette lettre, comme si elle venait ensuite : shin + kamatz = « cha ». Touchez la lettre pour l’entendre.', es: 'El hebreo escribe casi todas las vocales con pequeñas marcas. Una pequeña T bajo la letra se lee "a", como en "casa". Una vocal bajo una letra se dice justo después de esa letra, como si viniera a continuación: shin + kamatz = "sha". Toca la letra para oírla.' } },
    { kind: 'meet', letter: 'ל', name: 'Lamed', sound: 'l', syllables: ['לָ'], note: { en: 'The tallest letter. It says "l".', fr: 'La plus haute des lettres. Elle se lit « l ».', es: 'La letra más alta. Suena "l".' } },
    { kind: 'meet', letter: 'ו', name: 'Vav', sound: 'o / v', syllables: [], note: { en: 'Vav has two jobs. Today it carries the vowel "o"; in lesson 2 you will hear its own sound, "v".', fr: 'Le vav a deux rôles. Aujourd’hui il porte la voyelle « o » ; dans la leçon 2, vous entendrez son propre son, « v ».', es: 'La vav tiene dos funciones. Hoy lleva la vocal "o"; en la lección 2 oirás su propio sonido, "v".' } },
    { kind: 'vowel', mark: 'וֹ', name: 'Holam', sound: 'o', syllables: ['לוֹ', 'שׁוֹ'], note: { en: 'A vav with a dot on top says "o".', fr: 'Un vav avec un point au-dessus se lit « o ».', es: 'Una vav con un punto encima suena "o".' } },
    { kind: 'read', word: 'לוֹ', meaning: { en: 'to him', fr: 'à lui', es: 'a él' } },
    { kind: 'meet', letter: 'מ', final: 'ם', name: 'Mem', sound: 'm', syllables: ['מָ', 'מוֹ'], note: { en: 'At the end of a word, mem closes into a box: ם.', fr: 'En fin de mot, le mem se ferme en carré : ם.', es: 'Al final de una palabra, la mem se cierra como una caja: ם.' } },
    { kind: 'read', word: 'שָׁם', meaning: { en: 'there', fr: 'là-bas', es: 'allí' } },
    { kind: 'meet', letter: 'ה', name: 'He', sound: 'h', syllables: ['הָ', 'הוֹ'], note: { en: 'Says a soft "h". At the end of a word it is silent.', fr: 'Un « h » soufflé. En fin de mot, il ne se prononce pas.', es: 'Una "h" suave, como un suspiro. Al final de una palabra no suena.' } },
    { kind: 'read', word: 'מָה', meaning: { en: 'what', fr: 'quoi', es: 'qué' } },
    { kind: 'pick', answer: 'שָׁם', options: ['שָׁם', 'מָה', 'לוֹ'] },
    { kind: 'pick', answer: 'מָה', options: ['לוֹ', 'מָה', 'שָׁם'] },
    { kind: 'read', word: 'שָׁלוֹם', meaning: { en: 'hello, peace', fr: 'bonjour, paix', es: 'hola, paz' } },
    { kind: 'done', word: 'שָׁלוֹם', meaning: { en: 'hello, peace', fr: 'bonjour, paix', es: 'hola, paz' } },
  ]),
  L(2, ['ת', 'ד'], { en: 'Thank you: toda', fr: 'Merci : toda', es: 'Gracias: toda' }, [
    { kind: 'meet', letter: 'ת', name: 'Tav', sound: 't', syllables: [], note: { en: 'Says "t". Its left leg has a little foot.', fr: 'Se lit « t ». Sa jambe gauche a un petit pied.', es: 'Suena "t". Su pata izquierda tiene un piecito.' } },
    { kind: 'vowel', sign: true, mark: 'ּ', name: 'Dagesh', sound: '—', syllables: ['תָּ', 'תּוֹ'], note: { en: 'A dot inside a letter is a dagesh. In most letters it changes nothing: תּ is still "t". In three letters it does (lessons 3, 6 and 9).', fr: 'Un point à l’intérieur d’une lettre s’appelle un daguesh. Dans la plupart des lettres, il ne change rien : תּ reste « t ». Dans trois lettres, il change le son (leçons 3, 6 et 9).', es: 'Un punto dentro de una letra es un daguesh. En la mayoría de letras no cambia nada: תּ sigue siendo "t". En tres letras sí cambia el sonido (lecciones 3, 6 y 9).' } },
    { kind: 'meet', letter: 'ד', name: 'Dalet', sound: 'd', syllables: ['דָּ', 'דּוֹ'], note: { en: 'Says "d". Its roof sticks out on the right.', fr: 'Se lit « d ». Son toit dépasse à droite.', es: 'Suena "d". Su techo sobresale por la derecha.' } },
    { kind: 'read', word: 'דּוֹד', meaning: { en: 'uncle', fr: 'oncle', es: 'tío' } },
    { kind: 'meet', letter: 'ו', name: 'Vav', sound: 'v', syllables: ['וָ'], note: { en: 'Vav’s own sound: with a vowel under it, it says "v". With a dot on top (וֹ) it is the "o" from lesson 1.', fr: 'Le son propre du vav : avec une voyelle dessous, il se lit « v ». Avec un point dessus (וֹ), c’est le « o » de la leçon 1.', es: 'El sonido propio de la vav: con una vocal debajo suena "v". Con un punto encima (וֹ) es la "o" de la lección 1.' } },
    { kind: 'vowel', mark: 'ַ', name: 'Patah', sound: 'a', syllables: ['תַּ', 'דַּ', 'הַ', 'וַ'], note: { en: 'A short line under the letter is also "a". It sounds just like kamatz.', fr: 'Un petit trait sous la lettre se lit aussi « a », comme le kamatz.', es: 'Una rayita bajo la letra también suena "a", igual que el kamatz.' } },
    { kind: 'read', word: 'הַלּוֹ', meaning: { en: 'hello (on the phone)', fr: 'allô', es: '¿diga? (al teléfono)' } },
    { kind: 'read', word: 'לָמָּה', meaning: { en: 'why', fr: 'pourquoi', es: 'por qué' }, hint: 'LA-ma' },
    { kind: 'read', word: 'תּוֹדָה', meaning: { en: 'thank you', fr: 'merci', es: 'gracias' } },
    { kind: 'pick', answer: 'תּוֹדָה', options: ['דּוֹד', 'תּוֹדָה', 'הַלּוֹ'] },
    { kind: 'pick', answer: 'לָמָּה', options: ['שָׁלוֹם', 'לָמָּה', 'דּוֹד'], hint: 'LA-ma' },
    { kind: 'done', word: 'תּוֹדָה', meaning: { en: 'thank you', fr: 'merci', es: 'gracias' } },
  ]),
  L(3, ['א', 'ב'], { en: 'Mum and dad', fr: 'Papa et maman', es: 'Papá y mamá' }, [
    { kind: 'meet', letter: 'א', name: 'Alef', sound: '—', syllables: ['אָ', 'אוֹ'], note: { en: 'The first letter. Alef is silent: you only hear its vowel.', fr: 'La première lettre. L’aleph est muet : on n’entend que sa voyelle.', es: 'La primera letra. La álef es muda: solo se oye su vocal.' } },
    { kind: 'meet', letter: 'ב', name: 'Bet', sound: 'b / v', syllables: ['בָּ', 'בָ'], note: { en: 'The first of the three letters where the dagesh matters: בּ says "b", ב without the dot says "v".', fr: 'La première des trois lettres où le daguesh compte : בּ se lit « b », ב sans point se lit « v ».', es: 'La primera de las tres letras donde el daguesh importa: בּ suena "b", ב sin punto suena "v".' } },
    { kind: 'read', word: 'אַבָּא', meaning: { en: 'dad', fr: 'papa', es: 'papá' } },
    { kind: 'read', word: 'אָב', meaning: { en: 'father', fr: 'père', es: 'padre' } },
    { kind: 'vowel', mark: 'ֶ', name: 'Segol', sound: 'e', syllables: ['אֶ', 'בֶּ', 'לֶ'], note: { en: 'Three dots under the letter say "e", as in "bed".', fr: 'Trois points sous la lettre se lisent « è ».', es: 'Tres puntos bajo la letra suenan "e".' } },
    { kind: 'vowel', mark: 'ֵ', name: 'Tsere', sound: 'e', syllables: ['אֵ', 'בֵּ', 'מֵ'], note: { en: 'Two dots side by side also say "e". It sounds just like segol.', fr: 'Deux points côte à côte se lisent aussi « é », comme le segol.', es: 'Dos puntos uno al lado del otro también suenan "e", igual que la segol.' } },
    { kind: 'read', word: 'בַּת', meaning: { en: 'daughter', fr: 'fille (enfant)', es: 'hija' } },
    { kind: 'read', word: 'אֵלֶּה', meaning: { en: 'these', fr: 'ceux-ci', es: 'estos' }, hint: 'E-le' },
    { kind: 'pick', answer: 'אַבָּא', options: ['אַבָּא', 'בַּת', 'אָב'] },
    { kind: 'pick', answer: 'אָב', options: ['תּוֹדָה', 'אָב', 'אֵלֶּה'] },
    { kind: 'done', word: 'אַבָּא', meaning: { en: 'dad', fr: 'papa', es: 'papá' } },
  ]),
  L(4, ['י', 'נ', 'ן'], { en: 'Me and you', fr: 'Moi et toi', es: 'Yo y tú' }, [
    { kind: 'meet', letter: 'י', name: 'Yod', sound: 'y', syllables: ['יָ', 'יוֹ'], note: { en: 'The smallest letter. It says "y".', fr: 'La plus petite lettre. Elle se lit « y ».', es: 'La letra más pequeña. Suena "y".' } },
    { kind: 'vowel', mark: 'ִ', name: 'Hirik', sound: 'i', syllables: ['מִ', 'לִ', 'בִּ'], note: { en: 'One dot under the letter says "i", as in "ski". It is often followed by a silent yod: מִי.', fr: 'Un point sous la lettre se lit « i ». Souvent suivi d’un yod muet : מִי.', es: 'Un punto bajo la letra suena "i". A menudo le sigue una yod muda: מִי.' } },
    { kind: 'read', word: 'מִי', meaning: { en: 'who', fr: 'qui', es: 'quién' } },
    { kind: 'read', word: 'אִמָּא', meaning: { en: 'mum', fr: 'maman', es: 'mamá' } },
    { kind: 'read', word: 'יוֹם', meaning: { en: 'day', fr: 'jour', es: 'día' } },
    { kind: 'meet', letter: 'נ', final: 'ן', name: 'Nun', sound: 'n', syllables: ['נָ', 'נִ'], note: { en: 'Says "n". At the end of a word it drops down into a long line: ן.', fr: 'Se lit « n ». En fin de mot, elle descend en un long trait : ן.', es: 'Suena "n". Al final de una palabra baja en una línea larga: ן.' } },
    { kind: 'vowel', mark: 'ֲ', name: 'Hataf patah', sound: 'a', syllables: ['אֲ'], note: { en: 'A patah with two dots beside it: a quick "a".', fr: 'Un patah avec deux points à côté : un « a » rapide.', es: 'Una pataj con dos puntos al lado: una "a" rápida.' } },
    { kind: 'read', word: 'אֲנִי', meaning: { en: 'I, me', fr: 'je, moi', es: 'yo' } },
    { kind: 'read', word: 'יֵשׁ', meaning: { en: 'there is', fr: 'il y a', es: 'hay' } },
    { kind: 'read', word: 'אֵין', meaning: { en: 'there isn’t', fr: 'il n’y a pas', es: 'no hay' } },
    { kind: 'pick', answer: 'אִמָּא', options: ['אַבָּא', 'אִמָּא', 'מִי'] },
    { kind: 'pick', answer: 'אֵין', options: ['יֵשׁ', 'יוֹם', 'אֵין'] },
    { kind: 'done', word: 'אִמָּא', meaning: { en: 'mum', fr: 'maman', es: 'mamá' } },
  ]),
  L(5, ['ר', 'ק'], { en: 'Good morning', fr: 'Bonjour le matin', es: 'Buenos días' }, [
    { kind: 'meet', letter: 'ר', name: 'Resh', sound: 'r', syllables: ['רָ', 'רוֹ'], note: { en: 'Says "r", made in the throat like the French r. Its corner is round, unlike ד.', fr: 'Se lit « r », comme le r français. Son coin est arrondi, contrairement au ד.', es: 'Suena "r", en la garganta como la r francesa. Su esquina es redonda, a diferencia de ד.' } },
    { kind: 'read', word: 'שִׁיר', meaning: { en: 'song', fr: 'chanson', es: 'canción' } },
    { kind: 'meet', letter: 'ק', name: 'Kof', sound: 'k', syllables: ['קָ', 'קוֹ'], note: { en: 'Says "k". Its leg goes down below the line.', fr: 'Se lit « k ». Sa jambe descend sous la ligne.', es: 'Suena "k". Su pata baja por debajo de la línea.' } },
    { kind: 'read', word: 'קַר', meaning: { en: 'cold', fr: 'froid', es: 'frío' } },
    { kind: 'read', word: 'רַק', meaning: { en: 'only', fr: 'seulement', es: 'solo' } },
    { kind: 'vowel', mark: 'ֹ', name: 'Holam (without vav)', sound: 'o', syllables: ['בֹּ', 'לֹ', 'קֹ'], note: { en: 'Sometimes the "o" is only the dot, above the top left of the letter, with no vav.', fr: 'Parfois le « o » n’est que le point, en haut à gauche de la lettre, sans vav.', es: 'A veces la "o" es solo el punto, arriba a la izquierda de la letra, sin vav.' } },
    { kind: 'read', word: 'בֹּקֶר', meaning: { en: 'morning', fr: 'matin', es: 'mañana' } },
    { kind: 'pick', answer: 'קַר', options: ['רַק', 'קַר', 'שִׁיר'] },
    { kind: 'pick', answer: 'בֹּקֶר', options: ['בֹּקֶר', 'דּוֹד', 'אֵין'] },
    { kind: 'done', word: 'בֹּקֶר', meaning: { en: 'morning', fr: 'matin', es: 'mañana' } },
  ]),
  L(6, ['כ', 'ך', 'ח'], { en: 'Bread and yes', fr: 'Le pain et oui', es: 'Pan y sí' }, [
    { kind: 'meet', letter: 'כ', final: 'ך', name: 'Kaf', sound: 'k / kh', syllables: ['כָּ', 'כָ'], note: { en: 'The second letter where the dagesh matters: כּ says "k", כ says "kh", a rough sound from the throat. At the end of a word: ך.', fr: 'La deuxième lettre où le daguesh compte : כּ se lit « k », כ se lit « kh », un son raclé de la gorge. En fin de mot : ך.', es: 'La segunda letra donde el daguesh importa: כּ suena "k", כ suena "j", como en "jamón". Al final de una palabra: ך.' } },
    { kind: 'read', word: 'כֵּן', meaning: { en: 'yes', fr: 'oui', es: 'sí' } },
    { kind: 'vowel', mark: 'ְ', name: 'Sheva', sound: 'e / —', syllables: ['לְ', 'בְּ'], note: { en: 'Two dots one above the other. At the start of a word it is a quick "e"; elsewhere it is usually silent, as inside a final ךְ.', fr: 'Deux points l’un au-dessus de l’autre. En début de mot, un « e » rapide ; ailleurs, souvent muet, comme dans un ךְ final.', es: 'Dos puntos uno encima del otro. Al principio de una palabra es una "e" rápida; en otros sitios suele ser muda, como dentro de una ךְ final.' } },
    { kind: 'read', word: 'אֵיךְ', meaning: { en: 'how', fr: 'comment', es: 'cómo' } },
    { kind: 'meet', letter: 'ח', name: 'Het', sound: 'kh', syllables: ['חָ', 'חוֹ'], note: { en: 'Says the same "kh" as כ. ה has a small gap at the top left; ח has none.', fr: 'Se lit « kh », comme כ. Le ה a une petite ouverture en haut à gauche ; le ח n’en a pas.', es: 'Suena "j", igual que כ. La ה tiene un hueco arriba a la izquierda; la ח no.' } },
    { kind: 'read', word: 'חַם', meaning: { en: 'hot', fr: 'chaud', es: 'caliente' } },
    { kind: 'read', word: 'לֶחֶם', meaning: { en: 'bread', fr: 'pain', es: 'pan' } },
    { kind: 'read', word: 'מֶלֶךְ', meaning: { en: 'king', fr: 'roi', es: 'rey' } },
    { kind: 'pick', answer: 'כֵּן', options: ['כֵּן', 'אֵין', 'חַם'] },
    { kind: 'pick', answer: 'לֶחֶם', options: ['אֵיךְ', 'בֹּקֶר', 'לֶחֶם'] },
    { kind: 'done', word: 'לֶחֶם', meaning: { en: 'bread', fr: 'pain', es: 'pan' } },
  ]),
  L(7, ['ט', 'ז', 'ס'], { en: 'Good morning!', fr: 'Bonjour !', es: '¡Buenos días!' }, [
    { kind: 'meet', letter: 'ט', name: 'Tet', sound: 't', syllables: ['טָ', 'טוֹ'], note: { en: 'Says "t", just like ת.', fr: 'Se lit « t », comme ת.', es: 'Suena "t", igual que ת.' } },
    { kind: 'read', word: 'טוֹב', meaning: { en: 'good', fr: 'bon, bien', es: 'bueno' } },
    { kind: 'meet', letter: 'ז', name: 'Zayin', sound: 'z', syllables: ['זָ', 'זוֹ'], note: { en: 'Says "z". It looks like a vav with a hat.', fr: 'Se lit « z ». On dirait un vav avec un chapeau.', es: 'Suena "z" (como una s zumbante). Parece una vav con sombrero.' } },
    { kind: 'read', word: 'זֶה', meaning: { en: 'this', fr: 'ceci, c’est', es: 'esto' } },
    { kind: 'meet', letter: 'ס', name: 'Samekh', sound: 's', syllables: ['סָ', 'סוֹ'], note: { en: 'Says "s". It is round and closed.', fr: 'Se lit « s ». Elle est ronde et fermée.', es: 'Suena "s". Es redonda y cerrada.' } },
    { kind: 'read', word: 'סַבָּא', meaning: { en: 'grandpa', fr: 'papi', es: 'abuelo' }, hint: 'SA-ba' },
    { kind: 'read', word: 'כּוֹס', meaning: { en: 'glass, cup', fr: 'verre', es: 'vaso' } },
    { kind: 'pick', answer: 'טוֹב', options: ['כּוֹס', 'טוֹב', 'זֶה'] },
    { kind: 'pick', answer: 'סַבָּא', options: ['סַבָּא', 'אַבָּא', 'אִמָּא'] },
    { kind: 'read', word: 'בֹּקֶר טוֹב', meaning: { en: 'good morning', fr: 'bonjour', es: 'buenos días' } },
    { kind: 'done', word: 'בֹּקֶר טוֹב', meaning: { en: 'good morning', fr: 'bonjour', es: 'buenos días' } },
  ]),
  L(8, ['ע', 'ג'], { en: 'With and also', fr: 'Avec et aussi', es: 'Con y también' }, [
    { kind: 'meet', letter: 'ע', name: 'Ayin', sound: '—', syllables: ['עָ', 'עוֹ'], note: { en: 'Silent in modern Hebrew, like alef: you only hear its vowel.', fr: 'Muette en hébreu moderne, comme l’aleph : on n’entend que la voyelle.', es: 'Muda en hebreo moderno, como la álef: solo se oye la vocal.' } },
    { kind: 'read', word: 'עִם', meaning: { en: 'with', fr: 'avec', es: 'con' } },
    { kind: 'read', word: 'עוֹד', meaning: { en: 'more, again', fr: 'encore', es: 'más, otra vez' } },
    { kind: 'meet', letter: 'ג', name: 'Gimel', sound: 'g', syllables: ['גָּ', 'גוֹ'], note: { en: 'Says a hard "g", as in "go".', fr: 'Se lit « g » dur, comme dans « gâteau ».', es: 'Suena "g" fuerte, como en "gato".' } },
    { kind: 'read', word: 'גַּם', meaning: { en: 'also', fr: 'aussi', es: 'también' } },
    { kind: 'read', word: 'גָּדוֹל', meaning: { en: 'big', fr: 'grand', es: 'grande' } },
    { kind: 'pick', answer: 'עִם', options: ['גַּם', 'עִם', 'מִי'] },
    { kind: 'pick', answer: 'גָּדוֹל', options: ['גָּדוֹל', 'שָׁלוֹם', 'עוֹד'] },
    { kind: 'read', word: 'גַּם אֲנִי', meaning: { en: 'me too', fr: 'moi aussi', es: 'yo también' } },
    { kind: 'done', word: 'גַּם אֲנִי', meaning: { en: 'me too', fr: 'moi aussi', es: 'yo también' } },
  ]),
  L(9, ['פ', 'ף', 'צ', 'ץ'], { en: 'Here in the land', fr: 'Ici, dans le pays', es: 'Aquí, en el país' }, [
    { kind: 'meet', letter: 'פ', final: 'ף', name: 'Pe', sound: 'p / f', syllables: ['פָּ', 'פָ'], note: { en: 'The third letter where the dagesh matters: פּ says "p", פ says "f". At the end of a word: ף.', fr: 'La troisième lettre où le daguesh compte : פּ se lit « p », פ se lit « f ». En fin de mot : ף.', es: 'La tercera letra donde el daguesh importa: פּ suena "p", פ suena "f". Al final de una palabra: ף.' } },
    { kind: 'read', word: 'פֹּה', meaning: { en: 'here', fr: 'ici', es: 'aquí' } },
    { kind: 'read', word: 'יָפֶה', meaning: { en: 'pretty, nice', fr: 'beau, joli', es: 'bonito' } },
    { kind: 'meet', letter: 'צ', final: 'ץ', name: 'Tsadi', sound: 'ts', syllables: ['צָ', 'צוֹ'], note: { en: 'Says "ts", as in "cats". At the end of a word: ץ.', fr: 'Se lit « ts », comme dans « tsar ». En fin de mot : ץ.', es: 'Suena "ts". Al final de una palabra: ץ.' } },
    { kind: 'read', word: 'עֵץ', meaning: { en: 'tree', fr: 'arbre', es: 'árbol' } },
    { kind: 'read', word: 'אֶרֶץ', meaning: { en: 'land, country', fr: 'pays, terre', es: 'país, tierra' } },
    { kind: 'pick', answer: 'פֹּה', options: ['פֹּה', 'זֶה', 'מָה'] },
    { kind: 'pick', answer: 'אֶרֶץ', options: ['עֵץ', 'לֶחֶם', 'אֶרֶץ'] },
    { kind: 'read', word: 'יוֹם יָפֶה', meaning: { en: 'a nice day', fr: 'une belle journée', es: 'un día bonito' } },
    { kind: 'done', word: 'יוֹם יָפֶה', meaning: { en: 'a nice day', fr: 'une belle journée', es: 'un día bonito' } },
  ]),
  L(10, ['שׂ'], { en: 'The u sound', fr: 'Le son ou', es: 'El sonido u' }, [
    { kind: 'meet', letter: 'שׂ', name: 'Sin', sound: 's', syllables: ['שָׂ', 'שׂוֹ'], note: { en: 'The same letter as shin, but with the dot on the top left: it says "s".', fr: 'La même lettre que le shin, mais avec le point en haut à gauche : elle se lit « s ».', es: 'La misma letra que la shin, pero con el punto arriba a la izquierda: suena "s".' } },
    { kind: 'vowel', mark: 'וּ', name: 'Shuruk', sound: 'u', syllables: ['לוּ', 'תּוּ', 'סוּ'], note: { en: 'A vav with a dot in its middle says "u", as in "moon".', fr: 'Un vav avec un point au milieu se lit « ou ».', es: 'Una vav con un punto en medio suena "u".' } },
    { kind: 'read', word: 'הוּא', meaning: { en: 'he', fr: 'il, lui', es: 'él' } },
    { kind: 'read', word: 'תּוּת', meaning: { en: 'strawberry', fr: 'fraise', es: 'fresa' } },
    { kind: 'read', word: 'סוּכָּר', meaning: { en: 'sugar', fr: 'sucre', es: 'azúcar' } },
    { kind: 'read', word: 'יִשְׂרָאֵל', meaning: { en: 'Israel', fr: 'Israël', es: 'Israel' } },
    { kind: 'pick', answer: 'תּוּת', options: ['תּוּת', 'הוּא', 'דּוֹד'] },
    { kind: 'pick', answer: 'הוּא', options: ['מִי', 'זֶה', 'הוּא'] },
    { kind: 'done', word: 'יִשְׂרָאֵל', meaning: { en: 'Israel', fr: 'Israël', es: 'Israel' } },
  ]),
  L(11, [], { en: 'Longer words', fr: 'Des mots plus longs', es: 'Palabras más largas' }, [
    { kind: 'vowel', mark: 'ֻ', name: 'Kubutz', sound: 'u', syllables: ['שֻׁ', 'קֻ'], note: { en: 'Three slanted dots under a letter also say "u", like shuruk.', fr: 'Trois points en biais sous une lettre se lisent aussi « ou », comme le shourouk.', es: 'Tres puntos inclinados bajo una letra también suenan "u", como la shuruk.' } },
    { kind: 'read', word: 'שֻׁלְחָן', meaning: { en: 'table', fr: 'table', es: 'mesa' } },
    { kind: 'read', word: 'שְׁנַיִם', meaning: { en: 'two', fr: 'deux', es: 'dos' } },
    { kind: 'read', word: 'סְלִיחָה', meaning: { en: 'sorry, excuse me', fr: 'pardon', es: 'perdón' } },
    { kind: 'read', word: 'בְּבַקָּשָׁה', meaning: { en: 'please, you’re welcome', fr: 's’il vous plaît, je vous en prie', es: 'por favor, de nada' } },
    { kind: 'pick', answer: 'סְלִיחָה', options: ['תּוֹדָה', 'סְלִיחָה', 'שָׁלוֹם'] },
    { kind: 'pick', answer: 'בְּבַקָּשָׁה', options: ['בְּבַקָּשָׁה', 'שְׁנַיִם', 'יִשְׂרָאֵל'] },
    { kind: 'done', word: 'בְּבַקָּשָׁה', meaning: { en: 'please', fr: 's’il vous plaît', es: 'por favor' } },
  ]),
  L(12, [], { en: 'Read your first sentence', fr: 'Lisez votre première phrase', es: 'Lee tu primera frase' }, [
    { kind: 'read', word: 'שָׁלוֹם', meaning: { en: 'hello', fr: 'bonjour', es: 'hola' } },
    { kind: 'read', word: 'מָה שְׁלוֹמְךָ', meaning: { en: 'how are you? (to a man)', fr: 'comment vas-tu ? (à un homme)', es: '¿cómo estás? (a un hombre)' } },
    { kind: 'read', word: 'אֲנִי בְּסֵדֶר תּוֹדָה', meaning: { en: 'I’m fine, thanks', fr: 'ça va, merci', es: 'estoy bien, gracias' } },
    { kind: 'read', word: 'נָעִים מְאוֹד', meaning: { en: 'nice to meet you', fr: 'enchanté', es: 'mucho gusto' }, hint: 'na-IM' },
    { kind: 'pick', answer: 'נָעִים מְאוֹד', options: ['בֹּקֶר טוֹב', 'נָעִים מְאוֹד', 'גַּם אֲנִי'], hint: 'na-IM' },
    { kind: 'pick', answer: 'מָה שְׁלוֹמְךָ', options: ['מָה שְׁלוֹמְךָ', 'יוֹם יָפֶה', 'בְּבַקָּשָׁה'] },
    { kind: 'done', word: 'מָה שְׁלוֹמְךָ', meaning: { en: 'how are you?', fr: 'comment vas-tu ?', es: '¿cómo estás?' } },
  ]),
]

export const CORE_UNITS: AlephLesson[] = [
  U(1, { en: 'Greetings', fr: 'Saluer', es: 'Saludos' }),
  U(2, { en: 'Me and my family', fr: 'Moi et ma famille', es: 'Yo y mi familia' }),
  U(3, { en: 'Numbers', fr: 'Les nombres', es: 'Los números' }),
  U(4, { en: 'Café and food', fr: 'Café et nourriture', es: 'Café y comida' }),
  U(5, { en: 'At the shuk', fr: 'Au shouk', es: 'En el shuk' }),
  U(6, { en: 'Directions', fr: 'Trouver son chemin', es: 'Direcciones' }),
  U(7, { en: 'Days and time', fr: 'Les jours et l’heure', es: 'Días y horas' }),
  U(8, { en: 'Getting around', fr: 'Se déplacer', es: 'Moverse' }),
  U(9, { en: 'At home', fr: 'À la maison', es: 'En casa' }),
  U(10, { en: 'Weather', fr: 'La météo', es: 'El tiempo' }),
  U(11, { en: 'Feelings', fr: 'Les émotions', es: 'Sentimientos' }),
  U(12, { en: 'Shopping', fr: 'Faire les courses', es: 'De compras' }),
  U(13, { en: 'Phone and apps', fr: 'Téléphone et applis', es: 'Teléfono y apps' }),
  U(14, { en: 'Holidays', fr: 'Les fêtes', es: 'Las fiestas' }),
  U(15, { en: 'At the doctor', fr: 'Chez le médecin', es: 'En el médico' }),
]

export const ALEPH_LESSONS: AlephLesson[] = [...LETTER_LESSONS, ...CORE_UNITS]
