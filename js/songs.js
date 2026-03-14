// Happy Hardcore & Eurodance Song Database
// Gesorteerd op jaar voor verificatie, maar wordt geschud tijdens het spel

const SONGS = [
  // 1988-1992: Vroege rave/hardcore
  { title: "Pump Up the Jam", artist: "Technotronic", year: 1989 },
  { title: "Gonna Make You Sweat", artist: "C+C Music Factory", year: 1990 },
  { title: "Rhythm Is a Dancer", artist: "Snap!", year: 1992 },
  { title: "More and More", artist: "Captain Hollywood Project", year: 1992 },
  { title: "No More (I Can't Stand It)", artist: "Maxx", year: 1992 },

  // 1993: Eurodance hoogtepunt
  { title: "No Limit", artist: "2 Unlimited", year: 1993 },
  { title: "What Is Love", artist: "Haddaway", year: 1993 },
  { title: "Mr. Vain", artist: "Culture Beat", year: 1993 },
  { title: "Another Night", artist: "Real McCoy", year: 1993 },
  { title: "I Like to Move It", artist: "Reel 2 Real", year: 1993 },
  { title: "Are You Dreaming?", artist: "Twenty 4 Seven", year: 1993 },
  { title: "Tribal Dance", artist: "2 Unlimited", year: 1993 },
  { title: "Show Me Love", artist: "Robin S.", year: 1993 },
  { title: "Right in the Night", artist: "Jam & Spoon", year: 1993 },

  // 1994: Happy hardcore begint vorm te krijgen
  { title: "Set You Free", artist: "N-Trance", year: 1994 },
  { title: "Saturday Night", artist: "Whigfield", year: 1994 },
  { title: "The Rhythm of the Night", artist: "Corona", year: 1994 },
  { title: "Be My Lover", artist: "La Bouche", year: 1994 },
  { title: "We Are Together", artist: "Twenty 4 Seven", year: 1994 },
  { title: "Think About the Way", artist: "Ice MC", year: 1994 },
  { title: "Everybody's Free", artist: "Rozalla", year: 1994 },
  { title: "I've Been Thinking About You", artist: "Londonbeat", year: 1994 },

  // 1995: Gouden era
  { title: "Dreamer", artist: "Livin' Joy", year: 1995 },
  { title: "Can't Stop Raving", artist: "Dune", year: 1995 },
  { title: "Fred Come to Bed", artist: "E-Rotic", year: 1995 },
  { title: "Children", artist: "Robert Miles", year: 1995 },
  { title: "Sunny", artist: "Boney M.", year: 1995 },
  { title: "Cotton Eye Joe", artist: "Rednex", year: 1995 },
  { title: "Don't Stop (Wiggle Wiggle)", artist: "The Outhere Brothers", year: 1995 },

  // 1996: Happy hardcore hoogtepunt
  { title: "Clubbhopping", artist: "Klubbheads", year: 1996 },
  { title: "This Is Your Night", artist: "Amber", year: 1996 },
  { title: "Feel the Heat of the Night", artist: "Masterboy", year: 1996 },
  { title: "Freed from Desire", artist: "Gala", year: 1996 },
  { title: "I Will Survive", artist: "Chantay Savage", year: 1996 },
  { title: "Tom's Diner", artist: "DJ Arabesque", year: 1996 },

  // 1997: Eurodance &rave
  { title: "Barbie Girl", artist: "Aqua", year: 1997 },
  { title: "Uh La La La", artist: "Alexia", year: 1997 },
  { title: "Around the World", artist: "Daft Punk", year: 1997 },
  { title: "Return of the Mack", artist: "Mark Morrison", year: 1997 },
  { title: "Lovefool", artist: "The Cardigans", year: 1997 },

  // 1998
  { title: "How Much Is the Fish?", artist: "Scooter", year: 1998 },
  { title: "Blue (Da Ba Dee)", artist: "Eiffel 65", year: 1998 },
  { title: "We Like to Party!", artist: "Vengaboys", year: 1998 },
  { title: "9 PM (Till I Come)", artist: "ATB", year: 1998 },
  { title: "My Heart Will Go On", artist: "Celine Dion", year: 1998 },
  { title: "Tubthumping", artist: "Chumbawamba", year: 1998 },

  // 1999: Y2K rave
  { title: "Butterfly", artist: "Smile.dk", year: 1999 },
  { title: "Superstar", artist: "Toy-Box", year: 1999 },
  { title: "Sandstorm", artist: "Darude", year: 1999 },
  { title: "Kernkraft 400", artist: "Zombie Nation", year: 1999 },
  { title: "Better Off Alone", artist: "Alice DJ", year: 1999 },
  { title: "Not Over Yet", artist: "Grace", year: 1999 },
  { title: "Freestyler", artist: "Bomfunk MC's", year: 1999 },
  { title: "You Are Not Alone", artist: "Milk Inc.", year: 1999 },

  // 2000-2002
  { title: "Together", artist: "Prezioso feat. Marvin", year: 2001 },
  { title: "Castles in the Sky", artist: "Ian Van Dahl", year: 2001 },
  { title: "Something", artist: "Lasgo", year: 2001 },
  { title: "Hey Baby (Uhh, Ahh)", artist: "DJ Ötzi", year: 2001 },
  { title: "Heaven", artist: "DJ Sammy", year: 2001 },
  { title: "Maria (I Like It Loud)", artist: "Scooter", year: 2002 },
  { title: "Shooting Star", artist: "Flip & Fill", year: 2002 },
  { title: "The Logical Song", artist: "Scooter", year: 2002 },

  // 2003-2006: Modern happy hardcore
  { title: "We Are Hardcore", artist: "Hixxy", year: 2003 },
  { title: "Come With Me", artist: "Special D.", year: 2004 },
  { title: "Everytime We Touch", artist: "Cascada", year: 2005 },
  { title: "Tell Me Why", artist: "Gammer", year: 2006 },
  { title: "Now You're Gone", artist: "Basshunter", year: 2006 },

  // 2007-2010
  { title: "All I Ever Wanted", artist: "Basshunter", year: 2008 },
  { title: "Don't Stop the Music", artist: "Rihanna (Happy Hardcore Remix)", year: 2008 },
  { title: "Evacuate the Dancefloor", artist: "Cascada", year: 2009 },
  { title: "We Found Love", artist: "DJ Hixxy", year: 2012 },
];

// Schud de songs array
function shuffleSongs(arr) {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
