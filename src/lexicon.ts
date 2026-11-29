// Words the rules know, in Devanagari and Roman. Add variants here, not in the parser.
export type Side = 'left' | 'right' | 'straight';

const words = (s: string) => s.split('|');

// Longest phrases are matched first, so "seedhe haath" (right hand) beats "seedhe" (straight).
export const SIDES: Record<Side, string[]> = {
  left: words('left|lef|baaye|baayen|baayein|baaen|baen|bayen|bayein|baye|baayi|ulte haath|ulta haath|baaye haath|लेफ्ट|लेफ़्ट|बाएँ|बाएं|बायें|बाये|बाए|बाईं|बाई|उल्टे हाथ|उलटे हाथ'),
  right: words('right|rite|daaye|daayen|daayein|daaen|daen|dayen|dayein|daye|daayi|dahine|seedhe haath|seedha haath|sidhe haath|daaye haath|राइट|दाएँ|दाएं|दायें|दाये|दाए|दाईं|दाई|दाहिने|सीधे हाथ|सीधा हाथ'),
  straight: words('straight|seedha|seedhe|sidha|sidhe|go straight|सीधा|सीधे|सीधी|स्ट्रेट'),
};

export const TURN_WORDS = words('mudo|mudiye|mudna|mudein|mud jao|mud jaiye|ghumo|ghoomo|ghoom jao|turn|take a turn|मुड़ो|मुड़िए|मुड़ें|मुड़ना|मुड़ जाओ|मुड़ जाइए|घूमो|घूम जाओ');

// Verbs and fillers that follow a direction and carry no extra meaning.
export const FILLERS = words('lo|lena|le lo|lijiye|le lijiye|jao|jaiye|jana|chalo|chaliye|chalna|karo|kijiye|hai|hain|ki taraf|taraf|side|turn|take|go|the|a|your|aap|wahan|लो|लेना|ले लो|लीजिए|ले लीजिए|जाओ|जाइए|जाना|चलो|चलिए|चलना|करो|कीजिए|है|हैं|की तरफ|तरफ|साइड|आप|वहाँ|वहां|bhaiya|bhai|ji|aap|so|okay|basically|like|and|come|you|will|see|andar|aao|aana|aaiye|aakar|pe|ho|raha|rahe|le lena|mud|jana|jana hai|karke|pakadna|pakad lo|from there|wahan se|अरे|भैया|भाई|जी|अंदर|आओ|आना|आइए|आइये|आकर|हो|और');

export const CONNECTORS = words('phir|fir|uske baad|iske baad|then|and then|aur phir|after that|फिर|उसके बाद|इसके बाद|और फिर');

// Written after a place in Hindi, before it in English.
export const AFTER_PLACE = words('ke baad|ke paas se|ke paas|ke saamne se|ke saamne|ke samne|ke bagal mein|ke peeche|se|par|pe|के बाद|के पास से|के पास|के सामने से|के सामने|के बगल में|के पीछे|से|पर|पे');
export const BEFORE_PLACE = words('after|near|from|at|opposite|behind|next to');

export const HOUSE_WORDS = words('ghar|makaan|makan|gate|house|home|flat|building|kothi|darwaza|darwaaza|dukaan|घर|मकान|गेट|फ्लैट|फ़्लैट|बिल्डिंग|कोठी|दरवाज़ा|दरवाजा|दुकान');
export const HOUSE_LEADS = words('pehla|pahla|pehli|doosra|dusra|doosri|teesra|tisra|teesri|chautha|chauthi|paanchwa|neela|neeli|nila|laal|lal|hara|hari|peela|peeli|safed|kaala|kala|gulabi|bhura|bada|badi|chhota|chhoti|first|second|third|fourth|fifth|blue|red|green|yellow|white|black|pink|brown|big|small|number|mera|meri|hamara|पहला|पहली|दूसरा|दूसरी|तीसरा|तीसरी|चौथा|चौथी|पाँचवाँ|नीला|नीली|नीले|लाल|हरा|हरी|हरे|पीला|पीली|पीले|सफेद|सफ़ेद|काला|काली|काले|गुलाबी|भूरा|बड़ा|बड़ी|छोटा|छोटी|नंबर|मेरा|मेरी|हमारा');

export const FLOOR_NAMES = words('ground|pehli|pahli|doosri|dusri|teesri|tisri|chauthi|paanchvi|first|second|third|fourth|fifth|top|ग्राउंड|पहली|दूसरी|तीसरी|चौथी|पाँचवीं|पांचवी|सबसे ऊपर|थर्ड|सेकंड|सेकेंड|फर्स्ट|फोर्थ|टॉप|upar wali|upar wala|ऊपर वाली|ऊपर वाला|neeche wali|neeche wala|1st|2nd|3rd|4th|5th');
export const FLOOR_WORDS = words('manzil|manjil|manzeel|floor|मंज़िल|मंजिल|माला|फ्लोर|फ़्लोर');

// Said before a side ("do not turn left") or after it ("left mat lena") to reject it.
export const REJECT_BEFORE = words("do not|dont|don't|never|mat|मत");
export const REJECT_AFTER = words('mat|मत');
export const NEGATIONS = words('nahin|nahi|nai|no|sorry|matlab|not|नहीं|नही|सॉरी|मतलब');

// Replies. A "yes" counts only if nothing else was said, so "not correct" never confirms.
export const YES = words('perfect|bilkul|बिल्कुल|haan|han|haa|ha|theek|thik|sahi|yes|yeah|yep|correct|right|ok|okay|हाँ|हां|हा|ठीक|सही|यस|ओके');
export const YES_FILLERS = words("is|this|sab|bhai|ekdum|send|kar|do|एकदम|सब|ji|bilkul|hai|all|it's|that|looks|good|जी|बिल्कुल|है|यही");
export const NO = words('nahin|nahi|nai|no|not|galat|wrong|नहीं|नही|गलत|ग़लत|नो');
export const REPEAT = words('phir se|fir se|dobara|repeat|again|say again|फिर से|दोबारा|रिपीट');
export const REPEAT_FILLERS = words('suno|sunao|sunaiye|bolo|boliye|please|ek baar|सुनाओ|सुनाइए|बोलिए|बोलो');
export const RESTART = words('naya|new|start over|shuru se|नया|शुरू से');
export const RESTART_FILLERS = words('card|banao|banaiye|karo|shuru|please|कार्ड|बनाओ|बनाइए|करो|शुरू');
// Replies that carry no route information and must never become card content.
export const NON_ANSWERS = words('haan|han|ha|haa|yes|yeah|nahin|nahi|no|not|ok|okay|theek|thik|sahi|correct|hmm|um|uh|umm|wait|ruko|rukiye|rehne|do|chhodo|chodo|cancel|pata|mujhe|hai|ji|woh|tha|kya|what|sorry|achha|accha|hello|namaste|haanji|हाँ|हां|नहीं|नही|ठीक|सही|है|रहने|दो|रुको|पता|अच्छा|जी|क्या|छोड़ो|वो|था|मुझे|नमस्ते|हेलो|हम्म');
export const CANCEL = words('rehne do|rehne dijiye|chhodo|chodo|cancel|leave it|woh sahi tha|wahi sahi tha|sahi tha|रहने दो|रहने दीजिए|छोड़ो|वही सही था|सही था');
// Said in guided mode when there are no more turns.
export const DONE = words('bas|bus|ho gaya|aur nahi|aur nahin|koi nahi|nahi|nahin|no|done|that is all|thats all|no more|ghar aa gaya|aa gaya|बस|हो गया|और नहीं|कोई नहीं|नहीं|घर आ गया');
// What a visitor says in hands-free mode.
export const RIDER = {
  next: words('agla|aage|next|ho gaya|अगला|आगे|नेक्स्ट|हो गया'),
  back: words('pichla|pichhla|peeche|back|previous|पिछला|पीछे|बैक'),
  repeat: words('phir se|fir se|dobara|repeat|again|kya|फिर से|दोबारा|रिपीट|क्या'),
  arrived: words('pahunch gaya|pahuch gaya|pohonch gaya|mil gaya|arrived|reached|i am here|पहुँच गया|पहुंच गया|मिल गया'),
  stop: words('ruko|band karo|stop|bas|रुको|बंद करो|बस|स्टॉप'),
};
export const STEP_NAMES = words('step|kadam|number|स्टेप|कदम|नंबर');

export const NUMBERS: Record<string, number> = {
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
  ek: 1, one: 1, pehla: 1, pahla: 1, first: 1, एक: 1, वन: 1, पहला: 1,
  do: 2, two: 2, doosra: 2, dusra: 2, second: 2, दो: 2, टू: 2, दूसरा: 2,
  teen: 3, three: 3, teesra: 3, third: 3, तीन: 3, थ्री: 3, तीसरा: 3,
  char: 4, chaar: 4, four: 4, chautha: 4, fourth: 4, चार: 4, फोर: 4, चौथा: 4,
  paanch: 5, panch: 5, five: 5, पाँच: 5, पांच: 5,
  nau: 9, nine: 9, नौ: 9, das: 10, ten: 10, दस: 10, gyarah: 11, eleven: 11, ग्यारह: 11, barah: 12, twelve: 12, बारह: 12,
  chhe: 6, six: 6, छह: 6, छः: 6, saat: 7, seven: 7, सात: 7, aath: 8, eight: 8, आठ: 8,
};
