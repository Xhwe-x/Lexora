import { sentenceLessons } from './data'
import { words } from '../../data/words'

export const SENTENCE_PART_ROLES = ['主语', '谓语', '宾语', '间接宾语', '表语', '定语', '状语', '补语'] as const
export type SentencePartRole = typeof SENTENCE_PART_ROLES[number]
export type SentencePartWord = Readonly<{ text: string; ipa: string; zh: string; pos: string }>
export type SentencePart = Readonly<{ role: SentencePartRole; words: readonly SentencePartWord[] }>
export type SentencePartsSource = 'preset' | 'local-generator'
export type SentencePartsRecord = Readonly<{ sentence: string; translation?: string; sentenceParts: readonly SentencePart[]; source: SentencePartsSource }>
export type SentencePartsGeneration = Readonly<{ ok: true; record: SentencePartsRecord }> | Readonly<{ ok: false; reason: 'unsupported' }>

const MAX_SENTENCE = 2000
const MAX_PARTS = 32
const MAX_WORDS = 80
const MAX_METADATA = 200

const LEXICON: Readonly<Record<string, Omit<SentencePartWord, 'text'>>> = {
  i:{ipa:'/aɪ/',zh:'我',pos:'代词'}, you:{ipa:'/juː/',zh:'你；你们',pos:'代词'}, she:{ipa:'/ʃiː/',zh:'她',pos:'代词'}, we:{ipa:'/wiː/',zh:'我们',pos:'代词'}, he:{ipa:'/hiː/',zh:'他',pos:'代词'}, it:{ipa:'/ɪt/',zh:'它；这',pos:'代词'},
  can:{ipa:'/kæn/',zh:'能；可以',pos:'情态动词'}, do:{ipa:'/duː/',zh:'做；助动',pos:'动词'}, not:{ipa:'/nɒt/',zh:'不',pos:'副词'}, am:{ipa:'/æm/',zh:'是',pos:'动词'}, is:{ipa:'/ɪz/',zh:'是',pos:'动词'}, are:{ipa:'/ɑː(r)/',zh:'是',pos:'动词'},
  study:{ipa:'/ˈstʌdi/',zh:'学习',pos:'动词'}, studies:{ipa:'/ˈstʌdiz/',zh:'学习',pos:'动词'}, learn:{ipa:'/lɜːn/',zh:'学习',pos:'动词'}, learns:{ipa:'/lɜːnz/',zh:'学习',pos:'动词'}, watch:{ipa:'/wɒtʃ/',zh:'观看',pos:'动词'}, watches:{ipa:'/ˈwɒtʃɪz/',zh:'观看',pos:'动词'}, reads:{ipa:'/riːdz/',zh:'阅读',pos:'动词'}, likes:{ipa:'/laɪks/',zh:'喜欢',pos:'动词'}, reading:{ipa:'/ˈriːdɪŋ/',zh:'阅读',pos:'动名词'}, english:{ipa:'/ˈɪŋɡlɪʃ/',zh:'英语',pos:'名词'}, every:{ipa:'/ˈevri/',zh:'每一',pos:'限定词'}, day:{ipa:'/deɪ/',zh:'天',pos:'名词'},
  at:{ipa:'/æt/',zh:'在',pos:'介词'}, night:{ipa:'/naɪt/',zh:'夜晚',pos:'名词'},
  say:{ipa:'/seɪ/',zh:'说',pos:'动词'}, that:{ipa:'/ðæt/',zh:'那；那个',pos:'代词'}, again:{ipa:'/əˈɡen/',zh:'再一次',pos:'副词'}, know:{ipa:'/nəʊ/',zh:'知道',pos:'动词'}, what:{ipa:'/wɒt/',zh:'什么',pos:'代词'}, this:{ipa:'/ðɪs/',zh:'这；这个',pos:'代词'}, word:{ipa:'/wɜːd/',zh:'单词',pos:'名词'}, means:{ipa:'/miːnz/',zh:'意思是',pos:'动词'},
  if:{ipa:'/ɪf/',zh:'如果',pos:'连词'}, practice:{ipa:'/ˈpræktɪs/',zh:'练习',pos:'名词'}, will:{ipa:'/wɪl/',zh:'将会',pos:'情态动词'}, improve:{ipa:'/ɪmˈpruːv/',zh:'提高；改善',pos:'动词'}, be:{ipa:'/biː/',zh:'是',pos:'动词'}, afraid:{ipa:'/əˈfreɪd/',zh:'害怕的',pos:'形容词'}, of:{ipa:'/ɒv/',zh:'……的',pos:'介词'}, making:{ipa:'/ˈmeɪkɪŋ/',zh:'犯；制作',pos:'动词'}, mistakes:{ipa:'/mɪˈsteɪks/',zh:'错误',pos:'名词'},
  like:{ipa:'/laɪk/',zh:'喜欢',pos:'动词'}, tea:{ipa:'/tiː/',zh:'茶',pos:'名词'}, happy:{ipa:'/ˈhæpi/',zh:'高兴的',pos:'形容词'}, give:{ipa:'/ɡɪv/',zh:'给',pos:'动词'}, me:{ipa:'/miː/',zh:'我',pos:'代词'}, him:{ipa:'/hɪm/',zh:'他',pos:'代词'}, her:{ipa:'/hɜː(r)/',zh:'她',pos:'代词'}, us:{ipa:'/ʌs/',zh:'我们',pos:'代词'}, them:{ipa:'/ðem/',zh:'他们；她们；它们',pos:'代词'}, a:{ipa:'/ə/',zh:'一个',pos:'冠词'}, the:{ipa:'/ðə/',zh:'这个；那个',pos:'冠词'}, book:{ipa:'/bʊk/',zh:'书',pos:'名词'}, minute:{ipa:'/ˈmɪnɪt/',zh:'分钟',pos:'名词'}, they:{ipa:'/ðeɪ/',zh:'他们；她们；它们',pos:'代词'}, read:{ipa:'/riːd/',zh:'阅读',pos:'动词'}, music:{ipa:'/ˈmjuːzɪk/',zh:'音乐',pos:'名词'}, movies:{ipa:'/ˈmuːviz/',zh:'电影',pos:'名词'}, videos:{ipa:'/ˈvɪdiəʊz/',zh:'视频',pos:'名词'}, words:{ipa:'/wɜːdz/',zh:'单词',pos:'名词'}, lesson:{ipa:'/ˈlesn/',zh:'课程',pos:'名词'}, ready:{ipa:'/ˈredi/',zh:'准备好的',pos:'形容词'}, useful:{ipa:'/ˈjuːsfəl/',zh:'有用的',pos:'形容词'}, interesting:{ipa:'/ˈɪntrəstɪŋ/',zh:'有趣的',pos:'形容词'}, clear:{ipa:'/klɪə(r)/',zh:'清楚的',pos:'形容词'}, to:{ipa:'/tuː/',zh:'到；去',pos:'介词'},
  get:{ipa:'/ɡet/',zh:'起床；得到',pos:'动词'}, up:{ipa:'/ʌp/',zh:'向上；起床',pos:'副词'}, early:{ipa:'/ˈɜːli/',zh:'早地',pos:'副词'}, on:{ipa:'/ɒn/',zh:'在……上；在',pos:'介词'}, weekdays:{ipa:'/ˈwiːkdeɪz/',zh:'工作日',pos:'名词'}, ten:{ipa:'/ten/',zh:'十',pos:'数词'}, minutes:{ipa:'/ˈmɪnɪts/',zh:'分钟',pos:'名词'}, enough:{ipa:'/ɪˈnʌf/',zh:'足够的',pos:'形容词'}, for:{ipa:'/fɔː(r)/',zh:'为了；对于',pos:'介词'}, today:{ipa:'/təˈdeɪ/',zh:'今天',pos:'名词'},
  sentence:{ipa:'/ˈsentəns/',zh:'句子',pos:'名词'}, simple:{ipa:'/ˈsɪmpəl/',zh:'简单的',pos:'形容词'}, example:{ipa:'/ɪɡˈzɑːmpəl/',zh:'例子',pos:'名词'}, explain:{ipa:'/ɪkˈspleɪn/',zh:'解释',pos:'动词'}, blue:{ipa:'/bluː/',zh:'蓝色',pos:'名词'}, my:{ipa:'/maɪ/',zh:'我的',pos:'限定词'}, favorite:{ipa:'/ˈfeɪvərɪt/',zh:'最喜欢的',pos:'形容词'}, color:{ipa:'/ˈkʌlə(r)/',zh:'颜色',pos:'名词'},
  would:{ipa:'/wʊd/',zh:'想；会',pos:'情态动词'}, borrow:{ipa:'/ˈbɒrəʊ/',zh:'借',pos:'动词'}, pen:{ipa:'/pen/',zh:'钢笔',pos:'名词'}, help:{ipa:'/help/',zh:'帮助',pos:'动词'}, with:{ipa:'/wɪð/',zh:'和；带有',pos:'介词'}, sure:{ipa:'/ʃʊə(r)/',zh:'确定的',pos:'形容词'}, about:{ipa:'/əˈbaʊt/',zh:'关于',pos:'介词'}, answer:{ipa:'/ˈɑːnsə(r)/',zh:'答案；回答',pos:'名词'}
}
const tokenKey = (text: string) => text.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').toLowerCase()
const word = (text: string, role: SentencePartRole, previous?: string, next?: string): SentencePartWord => {
  const key = tokenKey(text)
  const metadata = Object.hasOwn(LEXICON, key) ? LEXICON[key] : { ipa: '', zh: '', pos: '' }
  // These are the authored contexts used by the shipped sentences, not a general tagger.
  const nextKey = next ? tokenKey(next) : ''
  let pos = metadata.pos
  if ((key === 'practice' || key === 'answer') && (role === '谓语' || (key === 'practice' && tokenKey(previous ?? '') === 'you'))) pos = '动词'
  if ((key === 'this' || key === 'that') && (['phrase', 'question'].includes(nextKey) || (Object.hasOwn(LEXICON, nextKey) && LEXICON[nextKey].pos === '名词'))) pos = '限定词'
  if (key === 'to' && ['speak', 'make', 'join', 'start', 'remember', 'study', 'travel'].includes(nextKey)) pos = '不定式标记'
  return { text, ipa: metadata.ipa, zh: metadata.zh, pos }
}
const part = (role: SentencePartRole, text: string): SentencePart => {
  const tokens = text.split(/\s+/).filter(Boolean)
  return { role, words: tokens.map((text, index) => word(text, role, tokens[index - 1], tokens[index + 1])) }
}
const record = (sentence: string, translation: string, groups: readonly [SentencePartRole, string][]): SentencePartsRecord => ({ sentence, translation, source: 'preset', sentenceParts: groups.map(([role, text]) => part(role, text)) })

/* These sentence-level groups are deliberately authored per reference sentence. They do
 * not promote the legacy draft annotations to reviewed grammar data. */
const GROUPS: Readonly<Record<string, readonly [SentencePartRole, string][]>> = {
  'Practice improves your ability to speak.': [['主语','Practice'],['谓语','improves'],['宾语','your ability'],['定语','to speak.']],
  'I accept your suggestion.': [['主语','I'],['谓语','accept'],['宾语','your suggestion.']],
  'Small steps help you achieve big goals.': [['主语','Small steps'],['谓语','help'],['宾语','you'],['补语','achieve big goals.']],
  'She gave me useful advice.': [['主语','She'],['谓语','gave'],['间接宾语','me'],['宾语','useful advice.']],
  'Do not be afraid to make mistakes.': [['谓语','Do not be'],['表语','afraid'],['补语','to make mistakes.']],
  'I agree with your idea.': [['主语','I'],['谓语','agree'],['补语','with your idea.']],
  'Please answer the question.': [['状语','Please'],['谓语','answer'],['宾语','the question.']],
  'We arrived at school early.': [['主语','We'],['谓语','arrived'],['状语','at school'],['状语','early.']],
  'I stayed home because it was raining.': [['主语','I'],['谓语','stayed'],['状语','home'],['状语','because it was raining.']],
  'I believe you can do it.': [['主语','I'],['谓语','believe'],['宾语','you can do it.']],
  'Can I borrow your pen?': [['谓语','Can'],['主语','I'],['谓语','borrow'],['宾语','your pen?']],
  'Please bring your notebook.': [['状语','Please'],['谓语','bring'],['宾语','your notebook.']],
  'Good habits build confidence.': [['主语','Good habits'],['谓语','build'],['宾语','confidence.']],
  'A new habit can change your day.': [['主语','A new habit'],['谓语','can change'],['宾语','your day.']],
  'Choose the best answer.': [['谓语','Choose'],['宾语','the best answer.']],
  'Your explanation is very clear.': [['主语','Your explanation'],['谓语','is'],['表语','very clear.']],
  'Please close the door.': [['状语','Please'],['谓语','close'],['宾语','the door.']],
  'This is a common English phrase.': [['主语','This'],['谓语','is'],['表语','a common English phrase.']],
  'Continue reading for ten minutes.': [['谓语','Continue'],['补语','reading'],['状语','for ten minutes.']],
  'I decided to study every morning.': [['主语','I'],['谓语','decided'],['补语','to study'],['状语','every morning.']],
  'These two words have different meanings.': [['主语','These two words'],['谓语','have'],['宾语','different meanings.']],
  'This question is not difficult.': [['主语','This question'],['谓语','is not'],['表语','difficult.']],
  'I listened to English during lunch.': [['主语','I'],['谓语','listened'],['补语','to English'],['状语','during lunch.']],
  'I get up early on weekdays.': [['主语','I'],['谓语','get up'],['状语','early'],['状语','on weekdays.']],
  'Ten minutes is enough for today.': [['主语','Ten minutes'],['谓语','is'],['表语','enough'],['状语','for today.']],
  'This sentence is a simple example.': [['主语','This sentence'],['谓语','is'],['表语','a simple example.']],
  'Can you explain this word?': [['谓语','Can'],['主语','you'],['谓语','explain'],['宾语','this word?']],
  'Blue is my favorite color.': [['主语','Blue'],['谓语','is'],['表语','my favorite color.']],
  'I finished my homework.': [['主语','I'],['谓语','finished'],['宾语','my homework.']],
  'Follow these three steps.': [['谓语','Follow'],['宾语','these three steps.']],
  'Do not forget your keys.': [['谓语','Do not forget'],['宾语','your keys.']],
  'The teacher is very friendly.': [['主语','The teacher'],['谓语','is'],['表语','very friendly.']],
  'I want to travel in the future.': [['主语','I'],['谓语','want'],['补语','to travel'],['状语','in the future.']],
  'What happened yesterday?': [['主语','What'],['谓语','happened'],['状语','yesterday?']],
  'Can you help me with this?': [['谓语','Can'],['主语','you'],['谓语','help'],['宾语','me'],['补语','with this?']],
  'Reading can improve your vocabulary.': [['主语','Reading'],['谓语','can improve'],['宾语','your vocabulary.']],
  'Sleep is important for learning.': [['主语','Sleep'],['谓语','is'],['表语','important'],['状语','for learning.']],
  'Walk instead of taking the bus.': [['谓语','Walk'],['状语','instead of taking the bus.']],
  'This book is interesting.': [['主语','This book'],['谓语','is'],['表语','interesting.']],
  'I will invite her to dinner.': [['主语','I'],['谓语','will invite'],['宾语','her'],['状语','to dinner.']],
  'Would you like to join us?': [['谓语','Would'],['主语','you'],['谓语','like'],['补语','to join us?']],
  'I learn English every day.': [['主语','I'],['谓语','learn'],['宾语','English'],['状语','every day.']],
  'I leave home at eight.': [['主语','I'],['谓语','leave'],['宾语','home'],['状语','at eight.']],
  'Listen to the sentence again.': [['谓语','Listen'],['补语','to the sentence'],['状语','again.']],
  'Maybe we can try again.': [['状语','Maybe'],['主语','we'],['谓语','can try'],['状语','again.']],
  'What is the meaning of this word?': [['主语','What'],['谓语','is'],['表语','the meaning of this word?']],
  'A mistake can help you learn.': [['主语','A mistake'],['谓语','can help'],['宾语','you'],['补语','learn.']],
  'Notice how the sentence changes.': [['谓语','Notice'],['宾语','how the sentence changes.']],
  'I often read before bed.': [['主语','I'],['状语','often'],['谓语','read'],['状语','before bed.']],
  'Practice English for ten minutes.': [['谓语','Practice'],['宾语','English'],['状语','for ten minutes.']],
  'I prepare my bag at night.': [['主语','I'],['谓语','prepare'],['宾语','my bag'],['状语','at night.']],
  'Ask a question if you are unsure.': [['谓语','Ask'],['宾语','a question'],['状语','if you are unsure.']],
  'She finished the task quickly.': [['主语','She'],['谓语','finished'],['宾语','the task'],['状语','quickly.']],
  'I read one page every day.': [['主语','I'],['谓语','read'],['宾语','one page'],['状语','every day.']],
  'I am ready to start.': [['主语','I'],['谓语','am'],['表语','ready'],['补语','to start.']],
  'Try to remember this phrase.': [['谓语','Try'],['补语','to remember this phrase.']],
  'Please repeat the sentence.': [['状语','Please'],['谓语','repeat'],['宾语','the sentence.']],
  'Review old words before learning new ones.': [['谓语','Review'],['宾语','old words'],['状语','before learning new ones.']],
  'Start with a simple sentence.': [['谓语','Start'],['补语','with a simple sentence.']],
  'Do not be afraid to speak English.': [['谓语','Do not be'],['表语','afraid'],['补语','to speak English.']],
  'I spend twenty minutes reading.': [['主语','I'],['谓语','spend'],['宾语','twenty minutes'],['补语','reading.']],
  'Let us start with five words.': [['谓语','Let'],['宾语','us'],['补语','start with five words.']],
  'I study after dinner.': [['主语','I'],['谓语','study'],['状语','after dinner.']],
  'Are you sure about the answer?': [['谓语','Are'],['主语','you'],['表语','sure'],['补语','about the answer?']],
  'We practice together.': [['主语','We'],['谓语','practice'],['状语','together.']],
  'I understand the main idea.': [['主语','I'],['谓语','understand'],['宾语','the main idea.']],
  'This phrase is useful in conversation.': [['主语','This phrase'],['谓语','is'],['表语','useful'],['状语','in conversation.']],
  'I usually study after dinner.': [['主语','I'],['状语','usually'],['谓语','study'],['状语','after dinner.']],
  'We visit our grandparents on Sunday.': [['主语','We'],['谓语','visit'],['宾语','our grandparents'],['状语','on Sunday.']],
  'Please wait a moment.': [['状语','Please'],['谓语','wait'],['状语','a moment.']],
  'I walk to work every day.': [['主语','I'],['谓语','walk'],['状语','to work'],['状语','every day.']],
  'I want to speak English well.': [['主语','I'],['谓语','want'],['补语','to speak English'],['状语','well.']],
  'I watch short English videos.': [['主语','I'],['谓语','watch'],['宾语','short English videos.']],
  'I wonder what this means.': [['主语','I'],['谓语','wonder'],['宾语','what this means.']],
  'Write one sentence with the new word.': [['谓语','Write'],['宾语','one sentence'],['补语','with the new word.']],
  'There is nothing wrong with trying again.': [['主语','There'],['谓语','is'],['主语','nothing'],['定语','wrong'],['补语','with trying again.']],
  'I study English every day.': [['主语','I'],['谓语','study'],['宾语','English'],['状语','every day.']],
  'She likes reading at night.': [['主语','She'],['谓语','likes'],['宾语','reading'],['状语','at night.']],
  'Can you say that again?': [['谓语','Can'],['主语','you'],['谓语','say'],['宾语','that'],['状语','again?']],
  'I do not know what this word means.': [['主语','I'],['谓语','do not know'],['宾语','what this word means.']],
  'If you practice every day, you will improve.': [['状语','If you practice every day,'],['主语','you'],['谓语','will improve.']],
  'Do not be afraid of making mistakes.': [['谓语','Do not be'],['表语','afraid'],['补语','of making mistakes.']]
}

const isPlainRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
export function validateSentenceParts(sentence: string, value: unknown): value is readonly SentencePart[] {
  if (typeof sentence !== 'string' || !sentence.trim() || sentence.length > MAX_SENTENCE || !Array.isArray(value) || !value.length || value.length > MAX_PARTS) return false
  const source = sentence.trim().replace(/\s+/g, ' ')
  const joined: string[] = []
  for (const item of value) {
    if (!isPlainRecord(item) || !Object.hasOwn(item, 'role') || !Object.hasOwn(item, 'words') || !Object.keys(item).every(key => key === 'role' || key === 'words') || !SENTENCE_PART_ROLES.includes((item as SentencePart).role) || !Array.isArray((item as SentencePart).words) || !(item as SentencePart).words.length || (item as SentencePart).words.length > MAX_WORDS) return false
    for (const itemWord of (item as SentencePart).words) {
      if (!isPlainRecord(itemWord) || !['text','ipa','zh','pos'].every(key => Object.hasOwn(itemWord, key)) || !Object.keys(itemWord).every(key => key === 'text' || key === 'ipa' || key === 'zh' || key === 'pos') || typeof itemWord.text !== 'string' || /\s/u.test(itemWord.text) || itemWord.text.length > MAX_SENTENCE || !itemWord.text.trim() || ![itemWord.ipa, itemWord.zh, itemWord.pos].every(field => typeof field === 'string' && field.length <= MAX_METADATA)) return false
      joined.push(itemWord.text)
    }
  }
  return joined.length <= MAX_WORDS && joined.join(' ') === source
}

const PRESETS = new Map<string, SentencePartsRecord>()
for (const source of [...words.map(item => ({ sentence: item.example, translation: item.exampleZh })), ...sentenceLessons.map(item => ({ sentence: item.en, translation: item.cn }))]) {
  const groups = GROUPS[source.sentence]
  if (!groups) throw new Error(`Missing preset sentence parts: ${source.sentence}`)
  const value = record(source.sentence, source.translation, groups)
  if (!validateSentenceParts(value.sentence, value.sentenceParts)) throw new Error(`Invalid preset sentence parts: ${source.sentence}`)
  PRESETS.set(source.sentence, value)
}

export const presetSentencePartsCount = PRESETS.size
export function getPresetSentenceParts(sentence: string) { return PRESETS.get(sentence) }

const BASE_SUBJECTS = new Set(['i', 'you', 'we', 'they'])
const THIRD_SUBJECTS = new Set(['he', 'she', 'it'])
const TRANSITIVE = new Set(['like', 'read', 'study', 'learn', 'watch'])
const NOUNS = new Set(['tea', 'book', 'minute', 'english', 'music', 'movies', 'videos', 'words', 'sentence', 'lesson'])
const ADJECTIVES = new Set(['happy', 'ready', 'useful', 'interesting', 'clear'])
const OBJECT_PRONOUNS = new Set(['me', 'you', 'him', 'her', 'us', 'them'])
const DETERMINERS = new Set(['a', 'the', 'my'])

function phrase(tokens: string[]) {
  if (tokens.length === 1 && NOUNS.has(tokens[0].toLowerCase())) return true
  return tokens.length === 2 && DETERMINERS.has(tokens[0].toLowerCase()) && NOUNS.has(tokens[1].toLowerCase())
}

function generatedGroups(sentence: string): readonly [SentencePartRole, string][] | undefined {
  if (!/^[A-Za-z ]+[.]?$/.test(sentence) || sentence.includes('  ')) return undefined
  const raw = sentence.replace(/[.]$/, '').split(' ')
  const lower = raw.map(token => token.toLowerCase())
  const suffix = sentence.endsWith('.') ? '.' : ''
  if (lower[0] === 'give' && raw.length >= 4 && OBJECT_PRONOUNS.has(lower[1]) && phrase(raw.slice(2))) {
    return [['谓语', raw[0]], ['间接宾语', raw[1]], ['宾语', `${raw.slice(2).join(' ')}${suffix}`]]
  }
  if (raw.length < 3 || (!BASE_SUBJECTS.has(lower[0]) && !THIRD_SUBJECTS.has(lower[0]))) return undefined
  if (['am', 'is', 'are'].includes(lower[1])) {
    const expected = lower[0] === 'i' ? 'am' : THIRD_SUBJECTS.has(lower[0]) ? 'is' : 'are'
    if (lower[1] !== expected) return undefined
    const tail = raw.slice(2)
    if (tail.length === 1 && ADJECTIVES.has(lower[2])) return [['主语', raw[0]], ['谓语', raw[1]], ['表语', `${tail[0]}${suffix}`]]
    if (phrase(tail)) return [['主语', raw[0]], ['谓语', raw[1]], ['表语', `${tail.join(' ')}${suffix}`]]
    return undefined
  }
  const base = THIRD_SUBJECTS.has(lower[0]) ? [...TRANSITIVE].find(verb => lower[1] === (verb.endsWith('y') ? `${verb.slice(0, -1)}ies` : /[sxz]$|sh$|ch$/u.test(verb) ? `${verb}es` : `${verb}s`)) : lower[1]
  if (!base || !TRANSITIVE.has(base) || !phrase(raw.slice(2))) return undefined
  return [['主语', raw[0]], ['谓语', raw[1]], ['宾语', `${raw.slice(2).join(' ')}${suffix}`]]
}
export function generateSentenceParts(sentence: string): SentencePartsGeneration {
  const source = sentence.trim().replace(/\s+/g, ' ')
  const groups = generatedGroups(source)
  if (!groups) return { ok: false, reason: 'unsupported' }
  const result: SentencePartsRecord = { sentence: source, source: 'local-generator', sentenceParts: groups.map(([role, text]) => part(role, text)) }
  if (result.sentenceParts.some(item => item.words.some(itemWord => !itemWord.ipa || !itemWord.zh || !itemWord.pos))) return { ok: false, reason: 'unsupported' }
  return validateSentenceParts(source, result.sentenceParts) ? { ok: true, record: result } : { ok: false, reason: 'unsupported' }
}
