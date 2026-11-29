// Demo sentences: complete, turn missing, self-correction.
export const SAMPLES: Record<'hi' | 'en', [string, string, string]> = {
  hi: [
    'शिव मंदिर के बाद लेफ्ट लो तीसरा घर नीला गेट दूसरी मंज़िल',
    'शिव मंदिर के बाद मुड़ो नीले गेट वाला घर',
    'पीपल के पेड़ से लेफ्ट नहीं राइट लाल गेट वाला घर',
  ],
  en: [
    'From the bus stand turn left after the temple, third house with a blue gate, second floor',
    'From the water tank take a turn, red gate house',
    'From the post office turn left, no right, green gate house',
  ],
};
