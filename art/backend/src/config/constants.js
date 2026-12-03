export const TPT_REGIMENS = ['3HP', '6H', '3RH'];

export const TPT_STATUS_MAP = {
  0: { code: 0, en: 'Start TPT', kh: 'ចាប់ផ្តើម TPT', badge: 'sky' },
  2: { code: 2, en: 'Continue TPT', kh: 'បន្តប្រើប្រាស់ TPT', badge: 'amber' },
  1: { code: 1, en: 'Complete / Stop', kh: 'បញ្ចប់ / ផ្អាក TPT', badge: 'emerald' },
};

export const TPT_OUTCOME_MAP = {
  0: { en: 'Completed', kh: 'បានបញ្ចប់ដោយជោគជ័យ' },
  1: { en: 'Stopped (Side effect / Other)', kh: 'ផ្អាក (ផលប៉ះពាល់/ផ្សេងៗ)' },
  2: { en: 'Transferred Out', kh: 'បញ្ជូនចេញ' },
  3: { en: 'TB Active / Lost', kh: 'វិវត្តទៅជា TB / បាត់ដាន' },
};

export const SEX_MAP = {
  1: { en: 'Male', kh: 'ប្រុស' },
  0: { en: 'Female', kh: 'ស្រី' },
};

export const AGE_GROUP_MAP = {
  '15+': { en: 'Adult (15+)', kh: 'ពេញវ័យ (១៥+)' },
  '≤14': { en: 'Child (≤14)', kh: 'កុមារ (≤១៤)' },
};
