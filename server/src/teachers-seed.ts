/**
 * Seed data for the `teachers` table, used by `pnpm server:setup` (db-setup +
 * seed.ts) when bootstrapping a fresh local/embedded database.
 *
 * This used to be imported straight from the frontend's `src/lib/db.ts`
 * (the hardcoded "mock teacher directory" that has since been removed — the
 * real directory now lives in the `teachers` table in Supabase, read
 * directly by the UI via `src/lib/teachers.ts`). This file keeps the same
 * sample rows available to the standalone Express/Postgres server so
 * `pnpm server:dev` still has something to serve locally, fully decoupled
 * from frontend code.
 */

export interface TeacherSeed {
  id: string
  name: string
  subjects: string[]
  grades: string
  rating: number
  reviews: number
  priceEtb: number
  area: string
  online: boolean
  inPerson: boolean
  verified: boolean
  bio: string
  freeTimes: string[]
  recentReviews: { by: string; stars: number; text: string }[]
}

export const teachers: TeacherSeed[] = [
  {
    id: 't1',
    name: 'Dawit Bekele',
    subjects: ['Mathematics', 'Physics'],
    grades: 'Grades 6–12',
    rating: 4.9,
    reviews: 26,
    priceEtb: 450,
    area: 'Bole, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Mathematics and physics teacher with eight years of experience preparing students for national exams.',
    freeTimes: ['Mon 4:00–6:00 PM', 'Wed 4:00–6:00 PM', 'Sat 9:00 AM–1:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Hana',
        stars: 5,
        text: 'Explains fractions clearly and sends the worksheet before class.',
      },
      {
        by: 'Selam',
        stars: 5,
        text: 'Patient and well prepared. My exam score improved a lot.',
      },
    ],
  },
  {
    id: 't2',
    name: 'Selamawit Girma',
    subjects: ['English', 'Psychology'],
    grades: 'Grades 4–12',
    rating: 4.8,
    reviews: 31,
    priceEtb: 400,
    area: 'Kazanchis, Addis Ababa',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'English language teacher and counsellor. Focuses on conversation, writing structure and study habits.',
    freeTimes: [
      'Tue 5:00–7:00 PM',
      'Thu 5:00–7:00 PM',
      'Sun 10:00 AM–12:00 PM',
    ],
    recentReviews: [
      {
        by: "Mimi's parent",
        stars: 5,
        text: 'My daughter now reads aloud without fear. Very kind teacher.',
      },
      {
        by: 'Jonas',
        stars: 4,
        text: 'Great writing feedback, homework is corrected quickly.',
      },
    ],
  },
  {
    id: 't3',
    name: 'Yonas Tesfaye',
    subjects: ['Guitar', 'Music theory'],
    grades: 'All ages',
    rating: 4.7,
    reviews: 18,
    priceEtb: 500,
    area: 'Sarbet, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Guitar teacher performing since high school. First lesson covers posture, tuning and one song you actually like.',
    freeTimes: ['Mon 6:00–8:00 PM', 'Fri 4:00–7:00 PM'],
    recentReviews: [
      {
        by: 'Miki',
        stars: 5,
        text: 'Played my first song in three weeks. Fun lessons.',
      },
      {
        by: 'Abel',
        stars: 4,
        text: 'Clear explanations, brings printed tabs.',
      },
    ],
  },
  {
    id: 't4',
    name: 'Ruth Hailu',
    subjects: ['Chemistry', 'Biology'],
    grades: 'Grades 9–12',
    rating: 4.9,
    reviews: 42,
    priceEtb: 550,
    area: 'Piassa, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Science teacher for Grade 10–12 students. Uses past exam questions every session and tracks where marks are lost.',
    freeTimes: ['Tue 2:00–5:00 PM', 'Thu 2:00–5:00 PM', 'Sat 2:00–5:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Miki',
        stars: 5,
        text: 'Strict about practice, but the results are real.',
      },
      {
        by: 'Hana',
        stars: 5,
        text: 'Chemistry finally makes sense. Diagrams are very clear.',
      },
    ],
  },
  {
    id: 't5',
    name: 'Abel Kebede',
    subjects: ['Mathematics'],
    grades: 'Grades 6–10',
    rating: 4.6,
    reviews: 15,
    priceEtb: 350,
    area: 'Megenagna, Addis Ababa',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'Friendly mathematics tutor for middle school students who need confidence back. Short quizzes at the start of every lesson.',
    freeTimes: ['Mon 5:00–7:00 PM', 'Wed 5:00–7:00 PM', 'Sun 2:00–5:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Jonas',
        stars: 5,
        text: 'Very patient with a shy learner. Homework is reasonable.',
      },
      { by: 'Sara', stars: 4, text: 'Good pace, explains step by step.' },
    ],
  },
  {
    id: 't6',
    name: 'Tigist Alemu',
    subjects: ['English', 'Homework help'],
    grades: 'Grades 1–8',
    rating: 4.8,
    reviews: 22,
    priceEtb: 300,
    area: 'Gerji, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Primary school teacher helping young learners with reading, spelling and homework routines. Parents receive a short note after each lesson.',
    freeTimes: ['Tue 3:00–5:00 PM', 'Thu 3:00–5:00 PM', 'Sat 9:00–11:00 AM'],
    recentReviews: [
      {
        by: 'Parent of Lidiya',
        stars: 5,
        text: 'Sends a note after every class. We know exactly what to practise.',
      },
      { by: 'Noam', stars: 5, text: 'Kind and structured. Recommended.' },
    ],
  },
  {
    id: 't7',
    name: 'Samuel Desalegn',
    subjects: ['Physics', 'Mathematics'],
    grades: 'Grades 9–12',
    rating: 4.5,
    reviews: 12,
    priceEtb: 480,
    area: 'Summit, Addis Ababa',
    online: true,
    inPerson: true,
    verified: false,
    bio: 'Engineering student tutoring senior students. Focus on solving under time pressure with past papers.',
    freeTimes: ['Mon 7:00–9:00 PM', 'Thu 7:00–9:00 PM', 'Sat 4:00–6:00 PM'],
    recentReviews: [
      {
        by: 'Yared',
        stars: 5,
        text: 'Great at explaining mechanics problems quickly.',
      },
      { by: 'Lia', stars: 4, text: 'Clear and friendly, good notes.' },
    ],
  },
  {
    id: 't8',
    name: 'Eleni Mengistu',
    subjects: ['Biology', 'Psychology'],
    grades: 'Grades 10–12',
    rating: 4.7,
    reviews: 19,
    priceEtb: 420,
    area: 'Bole, Addis Ababa',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'Biology teacher with a counselling background. Combines exam preparation with study-planning sessions for stressed students.',
    freeTimes: ['Wed 4:00–6:00 PM', 'Fri 4:00–6:00 PM', 'Sun 4:00–6:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Sara',
        stars: 5,
        text: 'Helped more with confidence than with biology alone.',
      },
      {
        by: 'Ephrem',
        stars: 4,
        text: 'Well organised notes before each class.',
      },
    ],
  },
  {
    id: 't9',
    name: 'Mulugeta Assefa',
    subjects: ['Mathematics', 'Homework help'],
    grades: 'Grades 1–8',
    rating: 4.4,
    reviews: 9,
    priceEtb: 280,
    area: 'Kality, Addis Ababa',
    online: false,
    inPerson: true,
    verified: true,
    bio: 'Retired mathematics teacher offering in-person lessons for primary students. Small groups of up to three learners.',
    freeTimes: ['Mon 9:00–11:00 AM', 'Wed 9:00–11:00 AM', 'Fri 9:00–11:00 AM'],
    recentReviews: [
      {
        by: 'Parent of two',
        stars: 5,
        text: 'Old-school teaching that works. The children enjoy the group.',
      },
      { by: 'Bethel', stars: 4, text: 'Very experienced and punctual.' },
    ],
  },
  {
    id: 't10',
    name: 'Hanna Wolde',
    subjects: ['Guitar', 'English'],
    grades: 'All ages',
    rating: 4.6,
    reviews: 14,
    priceEtb: 380,
    area: 'Approved area · online first',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'Guitar and English lessons with a focus on songs and pronunciation. Good fit for beginners of any age.',
    freeTimes: ['Tue 6:00–8:00 PM', 'Sat 10:00 AM–12:00 PM'],
    recentReviews: [
      { by: 'Mimi', stars: 5, text: 'Learned a full song in four lessons.' },
      { by: 'Noam', stars: 4, text: 'Fun and relaxed sessions.' },
    ],
  },
  {
    id: 't11',
    name: 'Meron Tadesse',
    subjects: ['Vocal & singing', 'Music theory'],
    grades: 'All ages',
    rating: 4.9,
    reviews: 22,
    priceEtb: 450,
    area: 'Bole, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Choir coach and vocal trainer. Breathing, range and stage confidence — with a short practice clip recorded after every lesson so you can rehearse alone.',
    freeTimes: ['Sun 9:00–11:00 AM', 'Wed 6:00–8:00 PM'],
    recentReviews: [
      {
        by: 'Hanna T.',
        stars: 5,
        text: 'She fixed my breathing in three lessons and my voice stopped shaking.',
      },
      { by: 'Dawit', stars: 5, text: 'Clear warm-ups and honest feedback.' },
    ],
  },
]

