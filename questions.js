// ====================================================================
//  YOUR QUIZ: edit this file, then commit and push.
// ====================================================================
//
//  QUESTION TYPES
//
//  Multiple choice  (answer = position of the right option, counting from 0)
//    { type: "choice", q: "Question?", options: ["A", "B", "C", "D"], answer: 1 }
//
//  Typed answer  (lenient: ignores capitals, punctuation, small typos)
//    { type: "text", q: "Question?", accept: ["Answer", "Other OK spelling"] }
//  Typed with two answer boxes (e.g. two songs at once):
//    { type: "text", q: "...", parts: [["Song one"], ["Song two", "alt name"]] }
//
//  Drop a pin on the map  (closer = more points)
//    { type: "pin", q: "Drop a pin on Paris", lat: 48.86, lon: 2.35, place: "Paris", view: "europe" }
//    view: "world" | "europe" | "usa" | [lonMin, latMin, lonMax, latMax]
//
//  Most likely to...  (everyone votes for a player)
//    { type: "vote", q: "Who is most likely to ...?" }
//
//  Funniest answer wins  (everyone types, then phones vote for the funniest)
//    { type: "funny", q: "Prompt", time: 60, voteTime: 30 }
//
//  Guess what someone picked  (that person answers live, everyone guesses)
//    { type: "about", person: "Ashleigh", q: "Ashleigh's favourite...?", options: [...] }
//
//  EXTRAS (any question)
//    time: 30                       seconds for this question
//    image: "images/photo.jpg"      a picture (put it in the images folder)
//    hat: true                      draw a Santa hat on the picture
//         or { x: 50, y: 10, size: 30, rot: -15 }  to move it (% of picture)
//    audio: { song: "last christmas", effect: "reverse", start: 40, length: 12 }
//       song   = part of the audio file's name (choose the files on the host screen)
//       effect = "normal" | "reverse" | "chipmunk" | "slow" | "underwater" | "intro"
//       start  = seconds into the song (default 30, or 0 for "intro")
//       length = seconds to play (default 12, or 1.5 for "intro")
//       Two songs at once: audio: [ {song: ...}, {song: ...} ]
//
//  Physical challenges (bottom of the file) pop up at random points in the quiz.
// ====================================================================

window.QUIZ = {
  title: "The Great Christmas Quiz",
  defaultTime: 20,

  rounds: [
    // ------------------------------------------------------------------
    {
      title: "Do the Robots Know Us?",
      subtitle: "We asked AI about your friends. Oh dear.",
      time: 60,
      questions: [
        // PLACEHOLDERS: replace with the real ones when you send the photos.
        {
          type: "choice",
          q: "What did Claude say was nice about this person?",
          options: ["Real compliment goes here", "Fake one", "Fake two", "Fake three"],
          answer: 0,
        },
        {
          type: "choice",
          q: "What did Grok think this person did for work?",
          options: ["Grok's real answer goes here", "Fake one", "Fake two", "Fake three"],
          answer: 0,
        },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Jingle Hells",
      subtitle: "Christmas songs, horribly mangled. Type the song title.",
      time: 30,
      questions: [
        {
          type: "text", q: "🔄 BACKWARDS. Name the song.",
          audio: { song: "last christmas", effect: "reverse", start: 45, length: 12 },
          accept: ["Last Christmas"],
        },
        {
          type: "text", q: "🎶🎶 TWO AT ONCE. Name both songs.",
          audio: [
            { song: "all i want for christmas", start: 55, length: 15 },
            { song: "merry xmas everybody", start: 50, length: 15 },
          ],
          parts: [["All I Want for Christmas Is You", "All I Want for Christmas"], ["Merry Xmas Everybody", "Merry Christmas Everybody"]],
          time: 40,
        },
        {
          type: "text", q: "🐿️ CHIPMUNK. Name the song.",
          audio: { song: "fairytale of new york", effect: "chipmunk", start: 60, length: 12 },
          accept: ["Fairytale of New York", "Fairy Tale of New York"],
        },
        {
          type: "text", q: "🌊 UNDERWATER. Name the song.",
          audio: { song: "driving home for christmas", effect: "underwater", start: 35, length: 14 },
          accept: ["Driving Home for Christmas"],
        },
        {
          type: "text", q: "⚡ FIRST SECOND ONLY. Name the song.",
          audio: { song: "rockin' around the christmas tree", effect: "intro" },
          accept: ["Rockin' Around the Christmas Tree", "Rocking Around the Christmas Tree"],
        },
        {
          type: "text", q: "🐌 SLOOOOW. Name the song.",
          audio: { song: "santa tell me", effect: "slow", start: 40, length: 10 },
          accept: ["Santa Tell Me"],
        },
        {
          type: "text", q: "🔄 BACKWARDS. Name the song.",
          audio: { song: "do they know it's christmas", effect: "reverse", start: 60, length: 12 },
          accept: ["Do They Know It's Christmas", "Do They Know Its Christmas", "Band Aid"],
        },
        {
          type: "text", q: "🎶🎶 TWO AT ONCE. Name both songs.",
          audio: [
            { song: "step into christmas", start: 30, length: 15 },
            { song: "i wish it could be christmas every", start: 40, length: 15 },
          ],
          parts: [["Step Into Christmas"], ["I Wish It Could Be Christmas Everyday", "I Wish It Could Be Christmas Every Day"]],
          time: 40,
        },
        {
          type: "text", q: "🐿️ CHIPMUNK. Name the song.",
          audio: { song: "stay another day", effect: "chipmunk", start: 50, length: 12 },
          accept: ["Stay Another Day"],
        },
        {
          type: "text", q: "⚡ FIRST SECOND ONLY. Name the song.",
          audio: { song: "wonderful christmastime", effect: "intro" },
          accept: ["Wonderful Christmastime", "Wonderful Christmas Time"],
        },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Around the World in 80 Mince Pies",
      subtitle: "Christmas geography. Drop pins, name places.",
      time: 30,
      questions: [
        {
          type: "pin", q: "Drop a pin on Myra (modern Demre), where the real St Nicholas was a bishop",
          lat: 36.245, lon: 29.985, place: "Myra / Demre, Turkey", view: "europe",
        },
        {
          type: "choice", q: "Where is this Christmas market?", image: "images/strasbourg.jpg",
          options: ["Strasbourg", "Bruges", "Prague", "Edinburgh"], answer: 0,
        },
        {
          type: "pin", q: "Drop a pin on Bethlehem",
          lat: 31.705, lon: 35.202, place: "Bethlehem", view: "world",
        },
        {
          type: "choice", q: "Which city is this famous Christmas tree in?", image: "images/rockefeller.jpg",
          options: ["Chicago", "New York", "Toronto", "London"], answer: 1,
        },
        {
          type: "pin", q: "Drop a pin on Christmas Island (yes, it's real)",
          lat: -10.49, lon: 105.62, place: "Christmas Island (Australia)", view: "world",
        },
        {
          type: "choice", q: "Which city's Christmas market is this?", image: "images/vienna.jpg",
          options: ["Munich", "Brussels", "Vienna", "Budapest"], answer: 2,
        },
        {
          type: "pin", q: "Drop a pin on the town of Santa Claus, Indiana",
          lat: 38.12, lon: -86.914, place: "Santa Claus, Indiana", view: "usa",
        },
        {
          type: "choice", q: "Where is this snowy Christmas village?", image: "images/rovaniemi.jpg",
          options: ["Tromsø, Norway", "Reykjavik, Iceland", "Rovaniemi, Finland", "Quebec, Canada"], answer: 2,
        },
        {
          type: "pin", q: "Drop a pin on the town of North Pole, Alaska",
          lat: 64.751, lon: -147.349, place: "North Pole, Alaska", view: "world",
        },
        {
          type: "choice", q: "Which city is this cathedral in?", image: "images/cologne.jpg",
          options: ["Milan", "York", "Cologne", "Barcelona"], answer: 2,
        },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Sleigh Ride to Glory",
      subtitle: "The festive sport round",
      questions: [
        // Add sports stars with Santa hats like this (put the photo in images/):
        // { type: "choice", q: "Which sport does this festive fellow play?", image: "images/athlete1.jpg",
        //   hat: true, options: ["Darts", "Snooker", "Bowls", "Curling"], answer: 0 },
        {
          type: "choice", q: "Where is the darts World Championship played over Christmas?",
          options: ["Wembley Arena", "Blackpool Tower", "Alexandra Palace", "Lakeside"], answer: 2,
        },
        {
          type: "text", q: "Which teenager won the darts World Championship in January 2025, aged 17?",
          accept: ["Luke Littler", "Littler"],
        },
        {
          type: "choice", q: "Which famous horse race is run at Kempton Park every Boxing Day?",
          options: ["The Grand National", "The King George VI Chase", "The Gold Cup", "The Boxing Day Derby"], answer: 1,
        },
        {
          type: "text", q: "On Christmas Day 1914, British and German soldiers stopped fighting to play which sport?",
          accept: ["Football", "Soccer"],
        },
        {
          type: "choice", q: "Which winter sport has a famous 'Four Hills' tournament over New Year?",
          options: ["Bobsleigh", "Ski jumping", "Curling", "Biathlon"], answer: 1,
        },
        {
          type: "text", q: "Santa's sleigh team: how many reindeer, counting Rudolph?",
          accept: ["9", "nine"],
        },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Christmas Chaos",
      subtitle: "No right answers. Only friends you'll lose.",
      questions: [
        { type: "vote", q: "Who is most likely to cry at the Christmas TV adverts?" },
        { type: "funny", q: "What is ACTUALLY in Santa's sack?", time: 60, voteTime: 30 },
        { type: "vote", q: "Who is most likely to re-gift last year's present... to the person who gave it?" },
        { type: "funny", q: "The worst possible present to give your mother-in-law", time: 60, voteTime: 30 },
        { type: "vote", q: "Who is most likely to fall asleep before the Christmas film finishes?" },
        { type: "funny", q: "Write the first line of Rudolph's furious resignation letter", time: 60, voteTime: 30 },
        { type: "vote", q: "Who is most likely to still have their decorations up in March?" },
        { type: "funny", q: "The wise man who brought myrrh. What's his excuse?", time: 60, voteTime: 30 },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "The Ashleigh Round",
      subtitle: "Ashleigh answers on her phone. Everyone else: guess what she picked.",
      time: 30,
      questions: [
        {
          type: "about", person: "Ashleigh", q: "What would Ashleigh rather unwrap?",
          options: ["Fluffy socks", "A spa day", "Cash in a card", "A puppy (sorry, landlord)"],
        },
        {
          type: "about", person: "Ashleigh", q: "Ashleigh's ultimate Christmas film?",
          options: ["Elf", "Home Alone", "Love Actually", "The Holiday"],
        },
        {
          type: "about", person: "Ashleigh", q: "How does Ashleigh wrap presents?",
          options: ["Perfect corners, ribbon, bow", "Lots of tape, lots of hope", "Gift bags only", "Gets someone else to do it"],
        },
        {
          type: "about", person: "Ashleigh", q: "4pm on Christmas Day. Where is Ashleigh?",
          options: ["Asleep on the sofa", "Fighting over a board game", "On her third Baileys", "Doing the washing up"],
        },
        {
          type: "about", person: "Ashleigh", q: "Which Christmas character is Ashleigh most like?",
          options: ["The Grinch", "Buddy the Elf", "Kevin McCallister", "Mrs Claus"],
        },
        {
          type: "about", person: "Ashleigh", q: "The one Christmas dinner item Ashleigh would fight for?",
          options: ["Pigs in blankets", "Roast potatoes", "Stuffing", "Yorkshire puddings (yes, at Christmas)"],
        },
      ],
    },
  ],

  // ====================================================================
  //  PHYSICAL CHALLENGES: each one interrupts the quiz at a random point.
  //   reaction   tap when the screen turns green (knockout, one out per round)
  //   tapfrenzy  tap as fast as you can for 5 seconds (knockout)
  //   shake      shake your phone for 10 seconds
  //   stopclock  stop a hidden clock at exactly 10 seconds
  //   shout      loudest scream wins (uses the microphone)
  //   fetch      a real-world race, e.g. bring the host a sock
  // ====================================================================
  challenges: [
    { type: "reaction" },
    { type: "tapfrenzy" },
    { type: "fetch", task: "Bring the host a SOCK! 🧦", button: "I'VE GOT ONE" },
    { type: "shake" },
    { type: "stopclock" },
    { type: "shout" },
    { type: "fetch", task: "Put something on your head that ISN'T a hat! 🎩", button: "DONE" },
  ],
};
