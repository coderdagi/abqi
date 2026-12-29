// Reference lists (not user data): subjects teachers can list and areas in
// Addis Ababa. Subject names are stored on teacher/booking rows, so keep
// existing names stable when adding new ones.

/** Ethiopian primary & secondary curriculum subjects. */
export const curriculumSubjects = [
  'Amharic',
  'Afaan Oromo',
  'Tigrinya',
  'Somali',
  'English',
  'Arabic',
  'French',
  'Mathematics',
  'General Science',
  'Environmental Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Geography',
  'History',
  'Social Studies',
  'Civics and Ethical Education',
  'Moral Education',
  'ICT / Computer',
  'Economics',
  'Business',
  'Accounting',
  'Entrepreneurship',
  'Agriculture',
  'Home Economics',
  'Technical Drawing',
  'Health Education',
  'Physical Education',
  'Art',
  'Music',
] as const

/** Extra skills and support topics, kept separate from the curriculum. */
export const extraSkills = [
  'Psychology',
  'Guitar',
  'Vocal & singing',
  'Music theory',
  'Coding',
  'Language conversation',
  'Homework help',
  'Exam preparation',
] as const

/** Every selectable subject: curriculum first, then extra skills. */
export const subjects = [...curriculumSubjects, ...extraSkills] as const

export const subjectGroups = [
  { label: 'Ethiopian curriculum', items: curriculumSubjects },
  { label: 'Extra skills', items: extraSkills },
] as const

/** Amharic display labels for curriculum subjects (values stay English). */
export const subjectLabelsAmharic: Record<string, string> = {
  Amharic: 'አማርኛ',
  'Afaan Oromo': 'አፋን ኦሮሞ',
  Tigrinya: 'ትግርኛ',
  Somali: 'ሶማሊኛ',
  English: 'እንግሊዝኛ',
  Arabic: 'አረብኛ',
  French: 'ፈረንሳይኛ',
  Mathematics: 'ሒሳብ',
  'General Science': 'አጠቃላይ ሳይንስ',
  'Environmental Science': 'የአካባቢ ሳይንስ',
  Physics: 'ፊዚክስ',
  Chemistry: 'ኬሚስትሪ',
  Biology: 'ባዮሎጂ',
  Geography: 'ጂኦግራፊ',
  History: 'ታሪክ',
  'Social Studies': 'ማህበራዊ ጥናት',
  'Civics and Ethical Education': 'ዜግነትና ሥነ-ምግባር ትምህርት',
  'Moral Education': 'የሥነ-ምግባር ትምህርት',
  'ICT / Computer': 'ኮምፒውተር / ICT',
  Economics: 'ኢኮኖሚክስ',
  Business: 'ቢዝነስ',
  Accounting: 'ሒሳብ አያያዝ',
  Entrepreneurship: 'ሥራ ፈጣሪነት',
  Agriculture: 'ግብርና',
  'Home Economics': 'የቤት ኢኮኖሚክስ',
  'Technical Drawing': 'ቴክኒካል ስዕል',
  'Health Education': 'የጤና ትምህርት',
  'Physical Education': 'የሰውነት ማጎልመሻ',
  Art: 'ሥነ-ጥበብ',
  Music: 'ሙዚቃ',
}

export const areas = [
  'Bole, Addis Ababa',
  'Kazanchis, Addis Ababa',
  'Piassa, Addis Ababa',
  'Sarbet, Addis Ababa',
  'Megenagna, Addis Ababa',
  'Gerji, Addis Ababa',
  'Summit, Addis Ababa',
  'Kality, Addis Ababa',
  'Approved area · online first',
] as const
