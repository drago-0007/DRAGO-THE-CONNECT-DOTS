export interface KollywoodMovie {
  title: string;
  hero: string;
  heroine: string;
  year: number;
  genre: string;
}

export const KOLLYWOOD_MOVIES: KollywoodMovie[] = [
  { title: 'Titanic', hero: 'Leonardo DiCaprio', heroine: 'Kate Winslet', year: 1997, genre: 'Romance / Drama' },
  { title: 'Inception', hero: 'Leonardo DiCaprio', heroine: 'Marion Cotillard', year: 2010, genre: 'Sci-Fi / Thriller' },
  { title: 'The Matrix', hero: 'Keanu Reeves', heroine: 'Carrie-Anne Moss', year: 1999, genre: 'Sci-Fi / Action' },
  { title: 'Avatar', hero: 'Sam Worthington', heroine: 'Zoe Saldana', year: 2009, genre: 'Sci-Fi / Adventure' },
  { title: 'La La Land', hero: 'Ryan Gosling', heroine: 'Emma Stone', year: 2016, genre: 'Musical / Romance' },
  { title: 'Interstellar', hero: 'Matthew McConaughey', heroine: 'Anne Hathaway', year: 2014, genre: 'Sci-Fi / Drama' },
  { title: 'The Dark Knight', hero: 'Christian Bale', heroine: 'Maggie Gyllenhaal', year: 2008, genre: 'Action / Crime' },
  { title: 'Jurassic Park', hero: 'Sam Neill', heroine: 'Laura Dern', year: 1993, genre: 'Adventure / Sci-Fi' },
  { title: 'Gladiator', hero: 'Russell Crowe', heroine: 'Connie Nielsen', year: 2000, genre: 'Historical / Action' },
  { title: 'Forrest Gump', hero: 'Tom Hanks', heroine: 'Robin Wright', year: 1994, genre: 'Drama / Romance' },
  { title: 'Speed', hero: 'Keanu Reeves', heroine: 'Sandra Bullock', year: 1994, genre: 'Action / Thriller' },
  { title: 'Pretty Woman', hero: 'Richard Gere', heroine: 'Julia Roberts', year: 1990, genre: 'Romantic Comedy' },
  { title: 'Mr and Mrs Smith', hero: 'Brad Pitt', heroine: 'Angelina Jolie', year: 2005, genre: 'Action / Comedy' },
  { title: 'The Notebook', hero: 'Ryan Gosling', heroine: 'Rachel McAdams', year: 2004, genre: 'Romance / Drama' },
  { title: 'Gravity', hero: 'George Clooney', heroine: 'Sandra Bullock', year: 2013, genre: 'Sci-Fi / Thriller' },
  { title: 'Top Gun', hero: 'Tom Cruise', heroine: 'Kelly McGillis', year: 1986, genre: 'Action / Drama' },
  { title: 'Edge of Tomorrow', hero: 'Tom Cruise', heroine: 'Emily Blunt', year: 2014, genre: 'Sci-Fi / Action' },
  { title: 'Mad Max Fury Road', hero: 'Tom Hardy', heroine: 'Charlize Theron', year: 2015, genre: 'Action / Adventure' },
  { title: 'Black Swan', hero: 'Vincent Cassel', heroine: 'Natalie Portman', year: 2010, genre: 'Psychological Thriller' },
  { title: 'Silver Linings Playbook', hero: 'Bradley Cooper', heroine: 'Jennifer Lawrence', year: 2012, genre: 'Comedy / Drama' },
  { title: 'Dune', hero: 'Timothee Chalamet', heroine: 'Zendaya', year: 2021, genre: 'Sci-Fi / Epic' },
  { title: 'A Star Is Born', hero: 'Bradley Cooper', heroine: 'Lady Gaga', year: 2018, genre: 'Musical / Drama' },
  { title: 'The Hunger Games', hero: 'Josh Hutcherson', heroine: 'Jennifer Lawrence', year: 2012, genre: 'Action / Sci-Fi' },
  { title: 'Iron Man', hero: 'Robert Downey Jr.', heroine: 'Gwyneth Paltrow', year: 2008, genre: 'Superhero / Action' },
];

export function normalizeMovieTitle(title: string): string {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildMaskedTitleClue(title: string): {
  maskedTitle: string;
  wordLengths: number[];
} {
  const words = String(title || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const wordLengths = words.map((word) => {
    const cleanLen = word.replace(/[^a-zA-Z0-9]/g, '').length;
    return cleanLen > 0 ? cleanLen : word.length;
  });

  const maskedWords = words.map((word) =>
    [...word]
      .map((ch, idx) => {
        if (!/[a-zA-Z0-9]/.test(ch)) return ch;
        return idx === 0 ? ch.toUpperCase() : '_';
      })
      .join(' ')
  );

  return {
    maskedTitle: maskedWords.join('   '),
    wordLengths,
  };
}
