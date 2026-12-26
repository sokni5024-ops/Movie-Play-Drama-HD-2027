export type HolidayCategory = 'official' | 'buddhist' | 'international';

export type HolidayArtKey =
  | 'new_year'
  | 'peace_dove'
  | 'women_rose'
  | 'khmer_new_year'
  | 'labour_tools'
  | 'lotus_candle'
  | 'royal_plough'
  | 'royal_crown'
  | 'constitution'
  | 'pchum_ben'
  | 'independence'
  | 'water_festival'
  | 'christmas'
  | 'valentine'
  | 'children'
  | 'teachers'
  | 'halloween'
  | 'new_year_eve';

export interface HolidayEntry {
  id: string;
  month: number; // 1–12
  day: number; // 1–31
  year?: number; // omit for fixed annual holidays
  nameKm: string;
  nameEn: string;
  shortDescKm: string;
  category: HolidayCategory;
  art: HolidayArtKey;
  /** Optional multi-day tag, e.g. "ថ្ងៃទី 1/3" */
  dayBadge?: string;
}

const FIXED_ANNUAL_HOLIDAYS: HolidayEntry[] = [
  {
    id: 'jan-1-new-year',
    month: 1,
    day: 1,
    nameKm: 'បុណ្យចូលឆ្នាំសកល',
    nameEn: "New Year's Day",
    shortDescKm: 'ថ្ងៃចាប់ផ្តើមឆ្នាំថ្មីអន្តរជាតិ (ឈប់សម្រាកផ្លូវការ)',
    category: 'official',
    art: 'new_year',
  },
  {
    id: 'jan-7-victory',
    month: 1,
    day: 7,
    nameKm: 'ទិវាជ័យជម្នះ ៧ មករា',
    nameEn: 'Victory Over Genocide Day',
    shortDescKm: 'ទិវារំឭកដល់ការរំដោះប្រជាជនកម្ពុជា ឆ្នាំ១៩៧៩',
    category: 'official',
    art: 'peace_dove',
  },
  {
    id: 'feb-14-valentine',
    month: 2,
    day: 14,
    nameKm: 'ទិវានៃក្តីស្រឡាញ់',
    nameEn: "Valentine's Day",
    shortDescKm: 'ថ្ងៃចែករំលែកក្តីស្រឡាញ់ជូនគ្រួសារ មិត្តភក្តិ និងគូស្នេហ៍',
    category: 'international',
    art: 'valentine',
  },
  {
    id: 'mar-8-women',
    month: 3,
    day: 8,
    nameKm: 'ទិវានារីអន្តរជាតិ',
    nameEn: "International Women's Day",
    shortDescKm: 'ថ្ងៃលើកកម្ពស់សិទ្ធិ និងគុណតម្លៃស្ត្រីទូទាំងពិភពលោក',
    category: 'official',
    art: 'women_rose',
  },
  {
    id: 'apr-14-kny',
    month: 4,
    day: 14,
    nameKm: 'បុណ្យចូលឆ្នាំខ្មែរ (មហាសង្ក្រាន្ត)',
    nameEn: 'Khmer New Year',
    shortDescKm: 'ថ្ងៃទទួលទេវតាឆ្នាំថ្មី និងលេងល្បែងប្រជាប្រិយ',
    category: 'official',
    art: 'khmer_new_year',
    dayBadge: 'ថ្ងៃទី ១/៣',
  },
  {
    id: 'apr-15-kny',
    month: 4,
    day: 15,
    nameKm: 'បុណ្យចូលឆ្នាំខ្មែរ (វនបត)',
    nameEn: 'Khmer New Year',
    shortDescKm: 'ថ្ងៃជូនកាដូម៉ែឪ និងពូនភ្នំខ្សាច់នៅវត្តអារាម',
    category: 'official',
    art: 'khmer_new_year',
    dayBadge: 'ថ្ងៃទី ២/៣',
  },
  {
    id: 'apr-16-kny',
    month: 4,
    day: 16,
    nameKm: 'បុណ្យចូលឆ្នាំខ្មែរ (ឡើងស័ក)',
    nameEn: 'Khmer New Year',
    shortDescKm: 'ថ្ងៃស្រង់ព្រះ និងសុំពរជ័យសិរីសួស្តីឆ្នាំថ្មី',
    category: 'official',
    art: 'khmer_new_year',
    dayBadge: 'ថ្ងៃទី ៣/៣',
  },
  {
    id: 'may-1-labour',
    month: 5,
    day: 1,
    nameKm: 'ទិវាពលកម្មអន្តរជាតិ',
    nameEn: 'International Labour Day',
    shortDescKm: 'ថ្ងៃគោរព និងអបអរសាទរអ្នកធ្វើការងារទាំងអស់',
    category: 'official',
    art: 'labour_tools',
  },
  {
    id: 'may-14-king-bd',
    month: 5,
    day: 14,
    nameKm: 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្មព្រះមហាក្សត្រ',
    nameEn: "King's Birthday",
    shortDescKm: 'ថ្វាយព្រះពរព្រះមហាក្សត្រ នរោត្តម សីហមុនី',
    category: 'official',
    art: 'royal_crown',
  },
  {
    id: 'jun-1-children',
    month: 6,
    day: 1,
    nameKm: 'ទិវាកុមារអន្តរជាតិ',
    nameEn: "International Children's Day",
    shortDescKm: 'ថ្ងៃយកចិត្តទុកដាក់ និងការពារសិទ្ធិកុមារ',
    category: 'international',
    art: 'children',
  },
  {
    id: 'jun-18-queen-bd',
    month: 6,
    day: 18,
    nameKm: 'ព្រះរាជពិធីបុណ្យចម្រើនព្រះជន្មសម្តេចម៉ែ',
    nameEn: "Queen Mother's Birthday",
    shortDescKm: 'ថ្វាយព្រះពរសម្តេចព្រះមហាក្សត្រី នរោត្តម មុនិនាថ',
    category: 'official',
    art: 'royal_crown',
  },
  {
    id: 'sep-24-constitution',
    month: 9,
    day: 24,
    nameKm: 'ទិវាប្រកាសរដ្ឋធម្មនុញ្ញ',
    nameEn: 'Constitution Day',
    shortDescKm: 'ទិវារំឭកដល់ការបង្កើតច្បាប់កំពូលនៃព្រះរាជាណាចក្រកម្ពុជា',
    category: 'official',
    art: 'constitution',
  },
  {
    id: 'oct-5-teachers',
    month: 10,
    day: 5,
    nameKm: 'ទិវាគ្រូបង្រៀន',
    nameEn: "World Teachers' Day",
    shortDescKm: 'ថ្ងៃដឹងគុណលោកគ្រូ អ្នកគ្រូ ដែលបានបង្ហាត់បង្រៀន',
    category: 'international',
    art: 'teachers',
  },
  {
    id: 'oct-15-king-father',
    month: 10,
    day: 15,
    nameKm: 'ទិវាប្រារព្ធពិធីគោរពព្រះវិញ្ញាណក្ខន្ធព្រះបរមរតនកោដ្ឋ',
    nameEn: 'Commemoration of King Father',
    shortDescKm: 'ទិវារំឭកដល់ព្រះបាទ នរោត្តម សីហនុ',
    category: 'official',
    art: 'lotus_candle',
  },
  {
    id: 'oct-29-coronation',
    month: 10,
    day: 29,
    nameKm: 'ព្រះរាជពិធីគ្រងព្រះបរមរាជសម្បត្តិ',
    nameEn: "King's Coronation Day",
    shortDescKm: 'ខួបឡើងគ្រងរាជ្យសម្បត្តិព្រះមហាក្សត្រ នរោត្តម សីហមុនី',
    category: 'official',
    art: 'royal_crown',
  },
  {
    id: 'oct-31-halloween',
    month: 10,
    day: 31,
    nameKm: 'បុណ្យ Halloween',
    nameEn: 'Halloween',
    shortDescKm: 'រាត្រីតែងខ្លួនកម្សាន្តបែបភ័យរន្ធត់អន្តរជាតិ',
    category: 'international',
    art: 'halloween',
  },
  {
    id: 'nov-9-independence',
    month: 11,
    day: 9,
    nameKm: 'បុណ្យឯករាជ្យជាតិ',
    nameEn: 'Independence Day',
    shortDescKm: 'ទិវាកម្ពុជាទទួលបានឯករាជ្យពេញលេញ ឆ្នាំ១៩៥៣',
    category: 'official',
    art: 'independence',
  },
  {
    id: 'dec-25-christmas',
    month: 12,
    day: 25,
    nameKm: 'បុណ្យណូអែល',
    nameEn: 'Christmas Day',
    shortDescKm: 'ថ្ងៃអបអរសាទរ សេចក្តីសុខ និងការចែករំលែកកាដូ',
    category: 'international',
    art: 'christmas',
  },
  {
    id: 'dec-29-peace',
    month: 12,
    day: 29,
    nameKm: 'ទិវាសន្តិភាពនៅកម្ពុជា',
    nameEn: 'Peace Day in Cambodia',
    shortDescKm: 'ទិវារំឭកដល់សន្តិភាពពេញលេញទូទាំងប្រទេស (ឈប់សម្រាក)',
    category: 'official',
    art: 'peace_dove',
  },
  {
    id: 'dec-31-nye',
    month: 12,
    day: 31,
    nameKm: 'រាត្រីឆ្លងឆ្នាំសកល',
    nameEn: "New Year's Eve",
    shortDescKm: 'យប់រាប់ថយក្រោយអបអរស្វាគមន៍ឆ្នាំថ្មី',
    category: 'international',
    art: 'new_year_eve',
  },
];

// Official lunar / movable Cambodia holidays (2026 Sub-Decree No. 167 & 2027 Sub-Decree No. 198)
const YEAR_SPECIFIC_HOLIDAYS: HolidayEntry[] = [
  // ---- 2026 ----
  {
    id: '2026-visak-bochea',
    year: 2026,
    month: 5,
    day: 1,
    nameKm: 'បុណ្យវិសាខបូជា',
    nameEn: 'Visak Bochea Day',
    shortDescKm: 'រំឭកថ្ងៃប្រសូត ត្រាស់ដឹង និងបរិនិព្វានព្រះពុទ្ធ',
    category: 'official',
    art: 'lotus_candle',
  },
  {
    id: '2026-royal-plough',
    year: 2026,
    month: 5,
    day: 5,
    nameKm: 'ព្រះរាជពិធីច្រត់ព្រះនង្គ័ល',
    nameEn: 'Royal Ploughing Ceremony',
    shortDescKm: 'ពិធីបើករដូវដាំដុះ និងទស្សន៍ទាយភោគផលកសិកម្ម',
    category: 'official',
    art: 'royal_plough',
  },
  {
    id: '2026-pchum-1',
    year: 2026,
    month: 10,
    day: 10,
    nameKm: 'បុណ្យភ្ជុំបិណ្ឌ',
    nameEn: 'Pchum Ben Festival',
    shortDescKm: 'ថ្ងៃធ្វើបុណ្យឧទ្ទិសកុសលជូនដូនតា និងញាតិសន្តាន',
    category: 'official',
    art: 'pchum_ben',
    dayBadge: 'ថ្ងៃទី ១/៣',
  },
  {
    id: '2026-pchum-2',
    year: 2026,
    month: 10,
    day: 11,
    nameKm: 'បុណ្យភ្ជុំបិណ្ឌ',
    nameEn: 'Pchum Ben Festival',
    shortDescKm: 'ថ្ងៃជួបជុំគ្រួសារ យកចង្ហាន់ទៅប្រគេនព្រះសង្ឃនៅវត្ត',
    category: 'official',
    art: 'pchum_ben',
    dayBadge: 'ថ្ងៃទី ២/៣',
  },
  {
    id: '2026-pchum-3',
    year: 2026,
    month: 10,
    day: 12,
    nameKm: 'បុណ្យភ្ជុំបិណ្ឌ',
    nameEn: 'Pchum Ben Festival',
    shortDescKm: 'ថ្ងៃបញ្ចប់ពិធីបុណ្យភ្ជុំបិណ្ឌធំ ជូនដំណើរដូនតា',
    category: 'official',
    art: 'pchum_ben',
    dayBadge: 'ថ្ងៃទី ៣/៣',
  },
  {
    id: '2026-water-1',
    year: 2026,
    month: 11,
    day: 23,
    nameKm: 'ព្រះរាជពិធីបុណ្យអុំទូក',
    nameEn: 'Water Festival (Bon Om Touk)',
    shortDescKm: 'ប្រណាំងទូក បណ្តែតប្រទីប និងអកអំបុក សំពះព្រះខែ',
    category: 'official',
    art: 'water_festival',
    dayBadge: 'ថ្ងៃទី ១/៣',
  },
  {
    id: '2026-water-2',
    year: 2026,
    month: 11,
    day: 24,
    nameKm: 'ព្រះរាជពិធីបុណ្យអុំទូក',
    nameEn: 'Water Festival (Bon Om Touk)',
    shortDescKm: 'រាត្រីសំពះព្រះខែ អកអំបុក និងទស្សនាប្រទីបភ្លឺចិញ្ចាច',
    category: 'official',
    art: 'water_festival',
    dayBadge: 'ថ្ងៃទី ២/៣',
  },
  {
    id: '2026-water-3',
    year: 2026,
    month: 11,
    day: 25,
    nameKm: 'ព្រះរាជពិធីបុណ្យអុំទូក',
    nameEn: 'Water Festival (Bon Om Touk)',
    shortDescKm: 'ថ្ងៃផ្តាច់ព្រ័ត្រប្រណាំងទូក និងបណ្តែតប្រទីបបញ្ចប់ពិធី',
    category: 'official',
    art: 'water_festival',
    dayBadge: 'ថ្ងៃទី ៣/៣',
  },

  // ---- 2027 ----
  {
    id: '2027-meak-bochea',
    year: 2027,
    month: 2,
    day: 21,
    nameKm: 'បុណ្យមាឃបូជា',
    nameEn: 'Meak Bochea Day',
    shortDescKm: 'ពិធីបុណ្យព្រះពុទ្ធសាសនារំឭកដល់ឱវាទបាតិមោក្ខ',
    category: 'buddhist',
    art: 'lotus_candle',
  },
  {
    id: '2027-visak-bochea',
    year: 2027,
    month: 5,
    day: 20,
    nameKm: 'បុណ្យវិសាខបូជា',
    nameEn: 'Visak Bochea Day',
    shortDescKm: 'រំឭកថ្ងៃប្រសូត ត្រាស់ដឹង និងបរិនិព្វានព្រះពុទ្ធ',
    category: 'official',
    art: 'lotus_candle',
  },
  {
    id: '2027-royal-plough',
    year: 2027,
    month: 5,
    day: 24,
    nameKm: 'ព្រះរាជពិធីច្រត់ព្រះនង្គ័ល',
    nameEn: 'Royal Ploughing Ceremony',
    shortDescKm: 'ពិធីបើករដូវដាំដុះ និងទស្សន៍ទាយភោគផលកសិកម្ម',
    category: 'official',
    art: 'royal_plough',
  },
  {
    id: '2027-pchum-1',
    year: 2027,
    month: 9,
    day: 29,
    nameKm: 'បុណ្យភ្ជុំបិណ្ឌ',
    nameEn: 'Pchum Ben Festival',
    shortDescKm: 'ថ្ងៃធ្វើបុណ្យឧទ្ទិសកុសលជូនដូនតា និងញាតិសន្តាន',
    category: 'official',
    art: 'pchum_ben',
    dayBadge: 'ថ្ងៃទី ១/៣',
  },
  {
    id: '2027-pchum-2',
    year: 2027,
    month: 9,
    day: 30,
    nameKm: 'បុណ្យភ្ជុំបិណ្ឌ',
    nameEn: 'Pchum Ben Festival',
    shortDescKm: 'ថ្ងៃជួបជុំគ្រួសារ យកចង្ហាន់ទៅប្រគេនព្រះសង្ឃនៅវត្ត',
    category: 'official',
    art: 'pchum_ben',
    dayBadge: 'ថ្ងៃទី ២/៣',
  },
  {
    id: '2027-pchum-3',
    year: 2027,
    month: 10,
    day: 1,
    nameKm: 'បុណ្យភ្ជុំបិណ្ឌ',
    nameEn: 'Pchum Ben Festival',
    shortDescKm: 'ថ្ងៃបញ្ចប់ពិធីបុណ្យភ្ជុំបិណ្ឌធំ ជូនដំណើរដូនតា',
    category: 'official',
    art: 'pchum_ben',
    dayBadge: 'ថ្ងៃទី ៣/៣',
  },
  {
    id: '2027-water-1',
    year: 2027,
    month: 11,
    day: 12,
    nameKm: 'ព្រះរាជពិធីបុណ្យអុំទូក',
    nameEn: 'Water Festival (Bon Om Touk)',
    shortDescKm: 'ប្រណាំងទូក បណ្តែតប្រទីប និងអកអំបុក សំពះព្រះខែ',
    category: 'official',
    art: 'water_festival',
    dayBadge: 'ថ្ងៃទី ១/៣',
  },
  {
    id: '2027-water-2',
    year: 2027,
    month: 11,
    day: 13,
    nameKm: 'ព្រះរាជពិធីបុណ្យអុំទូក',
    nameEn: 'Water Festival (Bon Om Touk)',
    shortDescKm: 'រាត្រីសំពះព្រះខែ អកអំបុក និងទស្សនាប្រទីបភ្លឺចិញ្ចាច',
    category: 'official',
    art: 'water_festival',
    dayBadge: 'ថ្ងៃទី ២/៣',
  },
  {
    id: '2027-water-3',
    year: 2027,
    month: 11,
    day: 14,
    nameKm: 'ព្រះរាជពិធីបុណ្យអុំទូក',
    nameEn: 'Water Festival (Bon Om Touk)',
    shortDescKm: 'ថ្ងៃផ្តាច់ព្រ័ត្រប្រណាំងទូក និងបណ្តែតប្រទីបបញ្ចប់ពិធី',
    category: 'official',
    art: 'water_festival',
    dayBadge: 'ថ្ងៃទី ៣/៣',
  },
];

export function getHolidaysForDate(year: number, monthZeroIndexed: number, day: number): HolidayEntry[] {
  const month = monthZeroIndexed + 1;
  const fixed = FIXED_ANNUAL_HOLIDAYS.filter((h) => h.month === month && h.day === day);
  const specific = YEAR_SPECIFIC_HOLIDAYS.filter(
    (h) => h.year === year && h.month === month && h.day === day
  );
  return [...fixed, ...specific];
}

export function getHolidaysForMonth(year: number, monthZeroIndexed: number): HolidayEntry[] {
  const month = monthZeroIndexed + 1;
  const fixed = FIXED_ANNUAL_HOLIDAYS.filter((h) => h.month === month);
  const specific = YEAR_SPECIFIC_HOLIDAYS.filter((h) => h.year === year && h.month === month);
  return [...fixed, ...specific].sort((a, b) => a.day - b.day);
}

export interface UpcomingHolidayInfo {
  holiday: HolidayEntry;
  date: Date;
  daysUntil: number;
}

export function getNextUpcomingHoliday(fromDate: Date): UpcomingHolidayInfo | null {
  const start = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  for (let offset = 1; offset <= 366; offset++) {
    const candidate = new Date(start);
    candidate.setDate(start.getDate() + offset);
    const list = getHolidaysForDate(
      candidate.getFullYear(),
      candidate.getMonth(),
      candidate.getDate()
    );
    if (list.length > 0) {
      return {
        holiday: list[0],
        date: candidate,
        daysUntil: offset,
      };
    }
  }
  return null;
}

export function getHolidayCategoryLabel(category: HolidayCategory): string {
  if (category === 'official') return 'ឈប់សម្រាកផ្លូវការ';
  if (category === 'buddhist') return 'បុណ្យព្រះពុទ្ធសាសនា';
  return 'ថ្ងៃពិសេស';
}
