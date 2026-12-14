// Aleph, the free starter track for complete beginners (spec: "Starter track for complete beginners (Aleph)").
// Phase 1 teaches the letters and vowels in 12 lessons, phase 2 the survival core in 15 units.
// Lessons without steps yet are listed so the track can show what comes next; they unlock as content ships.

export type Gloss = { en: string; fr: string; es: string }

export type AlephStep =
  /** Meet a letter: printed and handwritten shape, name, sound (shown through example syllables). */
  | { kind: 'meet'; letter: string; final?: string; name: string; syllables: string[]; note?: Gloss }
  /** Meet a vowel sign, shown on a letter already learned. */
  | { kind: 'vowel'; mark: string; name: string; sound: string; syllables: string[]; note?: Gloss }
  /** Read a real word made only of letters met so far. */
  | { kind: 'read'; word: string; meaning: Gloss; hint?: string }
  /** Pick the word that sounds like the transliteration shown. */
  | { kind: 'pick'; answer: string; options: string[]; hint?: string }
  /** End of the lesson: the word the learner can now read. */
  | { kind: 'done'; word: string; meaning: Gloss }

export interface AlephLesson {
  id: string
  phase: 1 | 2
  /** Position in its phase, from 1. */
  n: number
  title: Gloss
  /** Phase 1: the letters (base and final forms) this lesson teaches. */
  letters?: string[]
  steps: AlephStep[]
}

const L = (n: number, letters: string[], title: Gloss, steps: AlephStep[] = []): AlephLesson => ({ id: `L${n}`, phase: 1, n, title, letters, steps })
const U = (n: number, title: Gloss, steps: AlephStep[] = []): AlephLesson => ({ id: `U${n}`, phase: 2, n, title, steps })

export const LETTER_LESSONS: AlephLesson[] = [
  L(1, ['ש', 'ל', 'מ', 'ם', 'ה'], { en: 'Your first word: shalom', fr: 'Votre premier mot : shalom', es: 'Tu primera palabra: shalom' }, [
    { kind: 'meet', letter: 'ש', name: 'Shin', syllables: ['שָׁ'], note: { en: 'The dot on the top right makes it "sh".', fr: 'Le point en haut à droite donne le son « ch ».', es: 'El punto arriba a la derecha suena "sh".' } },
    { kind: 'vowel', mark: 'ָ', name: 'Kamatz', sound: 'a', syllables: ['שָׁ'], note: { en: 'A small T under the letter says "a", as in "father".', fr: 'Un petit T sous la lettre se lit « a », comme dans « papa ».', es: 'Una pequeña T bajo la letra se lee "a", como en "casa".' } },
    { kind: 'meet', letter: 'ל', name: 'Lamed', syllables: ['לָ'], note: { en: 'The tallest letter. It says "l".', fr: 'La plus haute des lettres. Elle se lit « l ».', es: 'La letra más alta. Suena "l".' } },
    { kind: 'vowel', mark: 'וֹ', name: 'Holam', sound: 'o', syllables: ['לוֹ', 'שׁוֹ'], note: { en: 'A vav with a dot on top says "o".', fr: 'Un vav avec un point au-dessus se lit « o ».', es: 'Una vav con un punto encima suena "o".' } },
    { kind: 'read', word: 'לוֹ', meaning: { en: 'to him', fr: 'à lui', es: 'a él' } },
    { kind: 'meet', letter: 'מ', final: 'ם', name: 'Mem', syllables: ['מָ', 'מוֹ'], note: { en: 'At the end of a word, mem closes into a box: ם.', fr: 'En fin de mot, le mem se ferme en carré : ם.', es: 'Al final de una palabra, la mem se cierra como una caja: ם.' } },
    { kind: 'read', word: 'שָׁם', meaning: { en: 'there', fr: 'là-bas', es: 'allí' } },
    { kind: 'meet', letter: 'ה', name: 'He', syllables: ['הָ', 'הוֹ'], note: { en: 'Says a soft "h". At the end of a word it is silent.', fr: 'Un « h » soufflé. En fin de mot, il ne se prononce pas.', es: 'Una "h" suave, como un suspiro. Al final de una palabra no suena.' } },
    { kind: 'read', word: 'מָה', meaning: { en: 'what', fr: 'quoi', es: 'qué' } },
    { kind: 'read', word: 'לָמָּה', meaning: { en: 'why', fr: 'pourquoi', es: 'por qué' }, hint: 'LA-ma' },
    { kind: 'pick', answer: 'שָׁם', options: ['שָׁם', 'מָה', 'לוֹ'] },
    { kind: 'pick', answer: 'לָמָּה', options: ['מָה', 'לָמָּה', 'שָׁם'], hint: 'LA-ma' },
    { kind: 'read', word: 'שָׁלוֹם', meaning: { en: 'hello, peace', fr: 'bonjour, paix', es: 'hola, paz' } },
    { kind: 'done', word: 'שָׁלוֹם', meaning: { en: 'hello, peace', fr: 'bonjour, paix', es: 'hola, paz' } },
  ]),
  L(2, ['ת', 'ד', 'ו'], { en: 'Thank you: toda', fr: 'Merci : toda', es: 'Gracias: toda' }),
  L(3, ['א', 'ב'], { en: 'Mum and dad', fr: 'Papa et maman', es: 'Papá y mamá' }),
  L(4, ['י', 'נ', 'ן'], { en: 'Me and you', fr: 'Moi et toi', es: 'Yo y tú' }),
  L(5, ['ר', 'ק'], { en: 'Good morning', fr: 'Bonjour le matin', es: 'Buenos días' }),
  L(6, ['כ', 'ך', 'ח'], { en: 'Bread and yes', fr: 'Le pain et oui', es: 'Pan y sí' }),
  L(7, ['ט', 'ז', 'ס'], { en: 'This is good', fr: "C'est bien", es: 'Esto está bien' }),
  L(8, ['ע', 'ג'], { en: 'With and also', fr: 'Avec et aussi', es: 'Con y también' }),
  L(9, ['פ', 'ף', 'צ', 'ץ'], { en: 'Here in the land', fr: 'Ici, dans le pays', es: 'Aquí, en el país' }),
  L(10, ['שׂ'], { en: 'The u sound', fr: 'Le son ou', es: 'El sonido u' }),
  L(11, [], { en: 'Silent vowels: sheva', fr: 'Voyelles muettes : le sheva', es: 'Vocales mudas: la sheva' }),
  L(12, [], { en: 'Read your first sentence', fr: 'Lisez votre première phrase', es: 'Lee tu primera frase' }),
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
