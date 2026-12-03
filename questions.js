// ====================================================================
//  YOUR QUIZ: edit this file, then commit and push.
// ====================================================================
//
//  QUESTION TYPES
//
//  choice     Multiple choice (answer = position of the right option, from 0)
//             { type: "choice", q: "...", options: ["A", "B", "C", "D"], answer: 1 }
//             Tick all that apply: multi: true, answer: [0, 2]   (a share of the points for each right tick, minus wrong ones)
//  text       Typed answer (lenient: ignores capitals, punctuation, small typos)
//             { type: "text", q: "...", accept: ["Answer", "Other OK spelling"] }
//             Two boxes:  parts: [["Song one"], ["Song two", "alt name"]]
//             labels: ["Song", "Artist"]  names the boxes on the phones
//             each: 250   points per right box (plus the same again for speed), instead of sharing 500
//  number     Closest guess wins   { type: "number", q: "...", answer: 22, unit: "yards" }
//  pin        Drop a pin: up to 500 for your place (closest first) + up to 500 for being within range km (default 3000)
//             { type: "pin", q: "...", lat: 48.86, lon: 2.35, place: "Paris", view: "europe", range: 1500 }
//             view: "world" | "europe" | "usa" | [lonMin, latMin, lonMax, latMax]
//             range: km away where points hit 0 (default 3000)
//  match      Drag to line up        { type: "match", q: "...", pairs: [["Name", "Sport"], ...] }
//             Add a photo to a pair: ["Name", "Sport", "images/name.jpg"]
//             faces: true  shows only the photos (names appear at the reveal)
//             Songs to match: put the song as a 4th item and the TV gets a ▶ button for each one
//               ["Tim", "Song 1", "images/people/tim.jpg", { song: "part of the file name", start: 40, length: 25 }]
//               (the songs stay in this order; the question only ends when you press Reveal or time runs out)
//  order      Drag into order        { type: "order", q: "...", items: [first ... last], top: "Smallest", bottom: "Biggest" }
//  tension    Aim for number 10 on a hidden list (#1–10 score 100–1000, #11+ lose 200 each step, not on it 0)
//             { type: "tension", q: "...", list: [["First"], ["Second", "alt name"], ... ] }   (10–15 entries, in order)
//  vote       Most likely to…        { type: "vote", q: "Who is most likely to ...?" }   (players + extras)
//  poll       Side with the majority { type: "poll", q: "...", options: ["A", "B"] }
//  faceoff    Two random people (players + extras), majority wins   { type: "faceoff", q: "Who would win a ...?" }
//             pair: ["Charlotte", "Hannah"]  pick these two instead (falls back to random if one isn't there)
//  funny      Everyone writes, everyone votes for the funniest   { type: "funny", q: "...", time: 60, voteTime: 30 }
//             Add image: "images/x.jpg" for a "caption this"
//  whowrote   Everyone writes anonymously, then guesses who wrote each one   { type: "whowrote", q: "...", time: 60 }
//  about      Guess what someone said   { type: "about", person: "Ashleigh", q: "...", options: [...], answer: 2 }
//             With an answer: decided in advance (that person sits it out and scores for each correct guess).
//             Without one: that person picks live on their phone.
//
//  EXTRAS (any question)
//    time: 30                       seconds for this question
//    topic: "Film"                  shown above the question as "1. Film"
//    bonus: { option: 1, points: 100, text: "..." }  extra points for anyone who picks that option, shown at the reveal
//    hideOptions: true              options only on the phones, not the big screen (or put it on a round)
//    image: "images/photo.jpg"      a picture (put it in the images folder)
//    art: "images/photo.jpg"        a picture on the big screen only (not the phones)
//    quote: "..."                   a quote shown under the answer at the reveal
//    hat: true                      draw a Santa hat on the picture
//         or { x: 50, y: 10, size: 30, rot: -15 }  to move it (% of picture)
//    clip: "clips/r2q1"             play ready-made clips instead (clips/r2q1.mp3, and -reveal.mp3 at the reveal).
//                                   Make them with: node tools/make-clips.js (full songs go in songs/)
//    audio: { song: "last christmas", effect: "reverse", start: 40, length: 12 }
//       song   = part of the audio file's name (choose the files on the host screen)
//       effect = "normal" | "reverse" | "chipmunk" | "slow" | "underwater" | "intro"
//       start  = seconds into the song (default 30, or 0 for "intro")
//       length = seconds to play (default 12, or 1.5 for "intro")
//       Two songs at once: audio: [ {song: ...}, {song: ...} ]
// ====================================================================

window.QUIZ = {
  title: "The Great Christmas Quiz",
  defaultTime: 20,

  // Secret missions: handed out at the start. The screen says only ONE person has one;
  // really everyone does. Revealed before the final results, and the host ticks who did it.
  missionPoints: 500,
  missionImage: "images/people/charlotte-spy.jpg", // shown on the big screen when the missions go out
  missions: [
    "Get someone to wear an item of your clothing",
    "Get someone to explain to you how to cook Brussels sprouts",
    "Get at least 3 people to start clapping",
    "Get someone to rate your outfit out of 10",
    "Get someone to work out how many gifts there are in total in the 12 Days of Christmas",
    "Get someone to make a turkey noise",
  ],

  // The only names allowed to join. They're always on the leaderboard, even before they join.
  players: ["Hannah", "Charlotte", "Kate", "Jamie", "Ollie", "Lewis"],

  // People who aren't playing but can be voted for and come up in face-offs
  extras: ["Tim", "Ashleigh"],

  // Photos shown in votes and face-offs, by name (players match on the name they join with)
  photos: {
    Ashleigh: "images/people/ashleigh.jpg",
    Charlotte: "images/people/charlotte.jpg",
    Hannah: "images/people/hannah.jpg",
    Jamie: "images/people/jamie.jpg",
    Kate: "images/people/kate.jpg",
    Lewis: "images/people/lewis.jpg",
    Ollie: "images/people/ollie.jpg",
    Tim: "images/people/tim.jpg",
  },

  rounds: [
    // ------------------------------------------------------------------
    {
      title: "AI",
      image: "images/people/tim-robot.jpg",
      subtitle: "We asked AI about your friends. Oh dear.",
      time: 120,
      questions: [
        {
          type: "choice",
          q: "I asked DeepSeek what is wrong with this lady. What did it say?",
          image: "images/friends/lost-a-bet.jpg",
          options: ["A broken ankle from a skiing trip", "She lost a bet", "Recovering from a sprained knee", "Too tired to walk after a big night out"],
          answer: 1,
          quote: "She is grinning way too much for someone who is actually injured or ill",
        },
        {
          type: "choice",
          q: "I asked DeepSeek what this guy's best feature is. What did it say?",
          image: "images/friends/hair.jpg",
          options: ["His warm, mischievous smile", "His cosy, effortlessly retro fleece", "His incredible gravity-defying hair", "His art taste"],
          answer: 2,
        },
        {
          type: "choice",
          q: "I asked Gemini what is happening here. What did it say?",
          image: "images/friends/magic-trick.jpg",
          options: ["A drunken piggyback race", "A magic trick", "A wrestling move gone wrong", "Someone looking for a lost phone"],
          answer: 1,
        },
        {
          type: "choice",
          q: "I asked ChatGPT how old this man is. What did it say?",
          image: "images/friends/how-old.jpg",
          options: ["28", "30", "32", "34"],
          answer: 2,
        },
        {
          type: "choice",
          q: "I asked DeepSeek what this lady is googling in the photo. What did it say?",
          image: "images/friends/googling.jpg",
          options: ["Best wine tasting near me", "How do I get down from this rock?", "How to look natural in photos", "Is it too early for a glass of rosé?"],
          answer: 1,
        },
        {
          type: "choice",
          q: "I asked DeepSeek what his best feature is. What did it say?",
          image: "images/friends/best-feature.jpg",
          options: ["His confidently well-defined lower-body silhouette", "His bold, sun-ready eyewear that radiates main-character energy", "His impressively sculpted, hill-conquering calves", "His warm, approachable peace sign that signals a positive mindset"],
          answer: 2,
        },
        {
          type: "choice",
          q: "I asked Gemini how old this lady is. What did it say?",
          image: "images/friends/windy.jpg",
          options: ["19", "23", "27", "31"],
          answer: 1,
        },
        {
          type: "choice",
          q: "We asked DeepSeek what is happening here. What did it say?",
          image: "images/friends/playful-prank.jpg",
          options: ["Two people racing to be first through a door", "Someone being stopped from leaving a party", "A rescue from a stuck door", "A playful prank"],
          answer: 3,
        },
        {
          type: "choice",
          q: "I asked ChatGPT how old this guy is. What did it say?",
          image: "images/friends/face-paint.jpg",
          options: ["17", "21", "25", "30"],
          answer: 1,
          quote: "He was actually 30 🎃",
        },
        {
          type: "choice",
          q: "I asked DeepSeek who is the hottest. Who did it pick?",
          image: "images/friends/hottest.jpg",
          options: ["Ollie", "Tim", "Hannah", "Lewis", "Ashleigh", "Kate", "David"],
          answer: 3,
          bonus: { option: 1, points: 100, text: "Bonus for picking Tim 😏" },
        },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Christmas Music",
      image: "images/people/ollie-music.jpg",
      subtitle: "Christmas songs, horribly mangled. Name the song and the artist.",
      time: 120,
      questions: [
        {
          type: "text", q: "🔄 DJ HANNAH (backwards). Name the song and the artist.", clip: "clips/r2q1", art: "images/music/q1.jpg",
          audio: { song: "last christmas", effect: "reverse", start: 45, length: 12 },
          labels: ["Song", "Artist"], each: 250,
          parts: [["Last Christmas"], ["Wham!", "Wham", "George Michael"]],
        },
        {
          type: "text", q: "🎶🎶 DJ KATE & DJ CHARLOTTE (two at once). Name both songs and both artists.", clip: "clips/r2q2", art: "images/music/q2.jpg",
          audio: [{ song: "war is over", start: 50, length: 15 }, { song: "merry xmas everybody", start: 50, length: 15 }],
          labels: ["Song 1", "Artist 1", "Song 2", "Artist 2"], each: 250,
          parts: [["Happy Xmas (War Is Over)", "War Is Over", "Happy Xmas", "Happy Xmas War Is Over", "So This Is Christmas"], ["John Lennon", "Lennon", "John and Yoko", "John Lennon and Yoko Ono", "Plastic Ono Band"], ["Merry Xmas Everybody", "Merry Christmas Everybody", "Merry Christmas Everyone", "Merry Xmas Everyone"], ["Slade", "Noddy Holder"]],
        },
        {
          type: "text", q: "🌊🔄 DJ JAMIE & DJ HANNAH (underwater and backwards). Name the song and the artist.", clip: "clips/r2q3", art: "images/music/q3.jpg",
          audio: { song: "fairytale of new york", effect: ["underwater", "reverse"], start: 60, length: 14 },
          labels: ["Song", "Artist"], each: 250,
          parts: [["Fairytale of New York", "Fairytale"], ["The Pogues", "Pogues", "Kirsty MacColl", "Shane MacGowan", "The Pogues and Kirsty MacColl"]],
        },
        {
          type: "text", q: "🐿️ DJ ASHLEIGH (chipmunk). Name the song and the artist.", clip: "clips/r2q4", art: "images/music/q4.jpg",
          audio: { song: "driving home for christmas", effect: "chipmunk", rate: 2.3, start: 35, length: 27.6 },
          labels: ["Song", "Artist"], each: 250,
          parts: [["Driving Home for Christmas", "Driving Home"], ["Chris Rea"]],
        },
        {
          type: "text", q: "🐌 DJ OLLIE (slooooow). Name the song and the artist.", clip: "clips/r2q5", art: "images/music/q5.jpg",
          audio: { song: "mary's boy child", effect: "slow", start: 60, length: 10 },
          labels: ["Song", "Artist"], each: 250,
          parts: [["Mary's Boy Child", "Mary's Boy Child Oh My Lord", "Oh My Lord"], ["Boney M", "Boney", "Harry Belafonte"]],
        },
        {
          type: "text", q: "🐌 DJ OLLIE (slooooow). Name the song and the artist.", clip: "clips/r2q6", art: "images/music/q6.jpg",
          audio: { song: "spaceman came", effect: "slow", start: 40, length: 10 },
          labels: ["Song", "Artist"], each: 250,
          parts: [["A Spaceman Came Travelling", "Spaceman Came Travelling", "Spaceman"], ["Chris de Burgh"]],
        },
        {
          type: "text", q: "🔄 DJ HANNAH (backwards). Name the song and the artist.", clip: "clips/r2q7", art: "images/music/q7.jpg",
          audio: { song: "do they know it's christmas", effect: "reverse", start: 60, length: 12 },
          labels: ["Song", "Artist"], each: 250,
          parts: [["Do They Know It's Christmas", "Do They Know It's Christmas Time", "Feed the World"], ["Band Aid", "Band Aid 1984", "Bob Geldof"]],
        },
        {
          type: "text", q: "🎶🎶 DJ KATE & DJ CHARLOTTE (two at once). Name both songs and both artists.", clip: "clips/r2q8", art: "images/music/q8.jpg",
          audio: [{ song: "step into christmas", start: 30, length: 15 }, { song: "i wish it could be christmas every", start: 40, length: 15 }],
          labels: ["Song 1", "Artist 1", "Song 2", "Artist 2"], each: 250,
          parts: [["Step Into Christmas"], ["Elton John", "Elton"], ["I Wish It Could Be Christmas Everyday", "I Wish It Could Be Christmas"], ["Wizzard", "Wizard", "Roy Wood"]],
        },
        {
          type: "text", q: "🐿️ DJ ASHLEIGH (chipmunk). Name the song and the artist.", clip: "clips/r2q9", art: "images/music/q9.jpg",
          audio: { song: "stay another day", effect: "chipmunk", start: 50, length: 21 },
          labels: ["Song", "Artist"], each: 250,
          parts: [["Stay Another Day"], ["East 17", "East Seventeen"]],
        },
        {
          type: "text", q: "⚡ DJ TIM (first second only). Name the song and the artist.", clip: "clips/r2q10", art: "images/music/q10.jpg",
          audio: { song: "wonderful christmastime", effect: "intro" },
          labels: ["Song", "Artist"], each: 250,
          parts: [["Wonderful Christmastime", "Wonderful Christmas"], ["Paul McCartney", "McCartney", "Paul McCartney and Wings", "Wings"]],
        },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Wrestle Mania",
      image: "images/ashleigh/wrestle-mania.jpg",
      subtitle: "No right answers. Only friends you'll lose.",
      time: 45,
      questions: [
        { type: "vote", q: "Who is most likely to cry at the Christmas adverts?", art: "images/people/lewis-cry.jpg" },
        { type: "poll", q: "🔥 HOT TAKE: the best thing on the Christmas plate?", options: ["Pigs in blankets", "Roast potatoes", "Stuffing", "Parsnips", "Turkey (lol)"] },
        { type: "faceoff", q: "🤼 Who would win a wrestle?", image: "images/ashleigh/wrestle.jpg" },
        { type: "faceoff", q: "🏊 Who is most likely to suggest skinny dipping?" },
        { type: "faceoff", q: "🦌 Who would survive longer in Lapland without any money?" },
        { type: "faceoff", q: "🎅 Who is most likely to have a crush on Santa?" },
        { type: "faceoff", q: "🎄 Who is most likely to eat a Christmas decoration?" },
        { type: "faceoff", q: "🥔 Who is most likely to keep a roast potato in their pocket for later?" },
        { type: "faceoff", q: "🧀 Who is most likely to eat a cheese board in the bath?" },
        { type: "faceoff", q: "🍷 Who gets kicked out of the work Christmas party first?" },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Tension",
      image: "images/friends/hair-tension.jpg",
      subtitle: "Aim for number 10. Go too far and it costs you. Each answer can only be claimed once!",
      time: 60,
      questions: [
        {
          type: "tension", q: "The 12 Days of Christmas gifts, in ALPHABETICAL order", art: "images/people/kate-partridge.jpg",
          list: [
            ["Calling birds", "Colly birds"], ["Drummers drumming", "Drummers"], ["French hens", "Hens"], ["Geese a-laying", "Geese"],
            ["Gold rings", "Golden rings", "Rings"], ["Ladies dancing", "Ladies"], ["Lords a-leaping", "Lords"], ["Maids a-milking", "Maids", "Milkmaids"],
            ["Partridge in a pear tree", "Partridge", "Pear tree"], ["Pipers piping", "Pipers"], ["Swans a-swimming", "Swans"], ["Turtle doves", "Doves"],
          ],
        },
        {
          // Wikipedia "List of highest-grossing Christmas films" (worldwide)
          type: "tension", q: "The highest-grossing Christmas films of all time (worldwide box office)", art: "images/ashleigh/mince-pie-film.jpg",
          list: [
            ["The Grinch", "Grinch"], ["Home Alone"], ["Alvin and the Chipmunks", "Alvin"], ["Home Alone 2", "Home Alone 2: Lost in New York", "Lost in New York"],
            ["How the Grinch Stole Christmas", "Dr. Seuss' How the Grinch Stole Christmas"], ["The Polar Express", "Polar Express"], ["A Christmas Carol"],
            ["Batman Returns"], ["Love Actually"], ["Die Hard 2", "Die Hard 2: Die Harder", "Die Harder"],
            ["Elf"], ["The Holiday", "Holiday"], ["The Santa Clause", "Santa Clause"], ["Red One"],
          ],
        },
        {
          // 2026–27 Premier League stadium capacities (Wikipedia). Villa Park is reduced this season for redevelopment.
          type: "tension", q: "This season's Premier League clubs, by stadium size (biggest first)", art: "images/friends/stadium-goal.jpg",
          list: [
            ["Manchester United", "Man United", "Man Utd", "Old Trafford"], ["Tottenham Hotspur", "Tottenham", "Spurs"], ["Liverpool", "Anfield"],
            ["Manchester City", "Man City", "City", "Etihad"], ["Arsenal", "Emirates"], ["Everton"], ["Newcastle United", "Newcastle"], ["Sunderland"],
            ["Chelsea", "Stamford Bridge"], ["Leeds United", "Leeds", "Elland Road"],
            ["Aston Villa", "Villa", "Villa Park"], ["Coventry City", "Coventry"], ["Brighton & Hove Albion", "Brighton"], ["Nottingham Forest", "Forest", "Nottm Forest"],
          ],
        },
        {
          // approximate average adult weights, farm + wild
          type: "tension", q: "The largest land animals in the UK (farm or wild), by average weight", art: "images/friends/nature-doc.jpg",
          list: [
            ["Cow", "Cattle", "Bull", "Ox", "Cows"], ["Horse", "Pony", "Horses"], ["Donkey"], ["Pig", "Hog", "Sow", "Pigs"],
            ["Deer", "Red deer", "Stag", "Fallow deer", "Roe deer", "Sika deer", "Muntjac", "Reindeer"],
            ["Wild boar", "Boar"], ["Sheep", "Lamb", "Ram", "Ewe"], ["Goat", "Feral goat"], ["Beaver"], ["Badger"],
            ["Otter"], ["Fox", "Red fox"], ["Wildcat", "Wild cat", "Scottish wildcat"],
          ],
        },
        {
          // a best-guess ranking of real (not artificial) Christmas trees grown each year; there's no official world list
          type: "tension", q: "The countries that grow the most real Christmas trees", art: "images/friends/christmas-tree.jpg",
          list: [
            ["United States", "USA", "US", "America", "United States of America"], ["Germany"], ["Denmark"], ["Canada"], ["Poland"],
            ["France"], ["United Kingdom", "UK", "Britain", "Great Britain", "England", "Scotland"], ["Belgium"], ["Austria"],
            ["Netherlands", "Holland", "The Netherlands"],
            ["Norway"], ["Ireland", "Republic of Ireland"], ["Sweden"],
          ],
        },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Geography",
      image: "images/friends/geography-postcard.jpg",
      subtitle: "Drop a pin. Points for beating everyone else, plus extra if you're actually close.",
      time: 120,
      questions: [
        // alternating: a place, then "Merry Christmas" in another language: pin where it's spoken
        { type: "pin", q: "Drop a pin on Bethlehem", art: "images/nativity.jpg", lat: 31.705, lon: 35.202, place: "Bethlehem", view: "world" },
        { type: "pin", q: "🗣️ “መልካም ገና” means Merry Christmas in Amharic. Where is it spoken?", lat: 9.03, lon: 38.74, place: "Ethiopia (Addis Ababa)", view: "world" },
        { type: "pin", q: "Drop a pin on Christmas Island (yes, it's real)", lat: -10.49, lon: 105.62, place: "Christmas Island (Australia)", view: "world" },
        { type: "pin", q: "🗣️ “შობას გილოცავთ” means Merry Christmas. Where is it spoken?", lat: 41.715, lon: 44.827, place: "Georgia (Tbilisi)", view: "world" },
        { type: "pin", q: "Where is this snowy Christmas village?", art: "images/rovaniemi.jpg", lat: 66.5436, lon: 25.8473, place: "Santa Claus Village, Rovaniemi, Finland", view: "europe", range: 1500 },
        { type: "pin", q: "🗣️ “Meri Kirihimete” means Merry Christmas. Where is it spoken?", lat: -38.68, lon: 176.07, place: "New Zealand", view: "world" },
        { type: "pin", q: "Where is this?", art: "images/rockefeller.jpg", lat: 40.7587, lon: -73.9787, place: "Rockefeller Center, New York", view: "world" },
        { type: "pin", q: "🗣️ “Njohya ar pa 'mu̲i ne njohya 'na'yo nje̲ya” means Merry Christmas. Where is it spoken?", lat: 20.19, lon: -100.14, place: "Querétaro, Mexico", view: "world" },
        { type: "pin", q: "Where is this?", art: "images/harbin.jpg", lat: 45.80, lon: 126.53, place: "Harbin Ice and Snow Festival, China", view: "world" },
        { type: "pin", q: "🗣️ “אַ פֿריילעכן ניטל” means Merry Christmas. Where is it spoken most today?", lat: 31.778, lon: 35.235, place: "Israel (Jerusalem)", view: "world" },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "The Ashleigh Round",
      image: "images/ashleigh/ash-title.jpg",
      subtitle: "We asked Ashleigh. Now you guess what she said.",
      time: 30,
      hideOptions: true,
      questions: [
        // Ask Ashleigh, then add  answer: 0/1/2/3  to each one (0 = first option).
        // Questions without an answer are answered live by Ashleigh on her phone.
        { topic: "Film", type: "about", person: "Ashleigh", q: "Which Christmas character is Ashleigh most like?", options: ["The Grinch", "Kevin McCallister", "Buddy the Elf", "Frosty the Snowman", "Rudolph"], answer: 2, art: "images/ashleigh/film.jpg" },
        { topic: "Tits", type: "choice", q: "Which common British tit has a black stripe down its yellow belly?", options: ["Blue tit", "The great tit", "Coal tit", "Kate"], answer: 1, art: "images/ashleigh/ash-bird.jpg" },
        { topic: "Rounders", type: "choice", q: "How many players are on a standard UK rounders team?", options: ["7", "9", "11", "15"], answer: 1, art: "images/ashleigh/ash-rounders.jpg" },
        { topic: "Japan", type: "choice", q: "What is the nickname for a Japanese manhole enthusiast?", options: ["A Lidhead", "A Drain Spotter", "A Manholer", "A Futa-otaku"], answer: 2, art: "images/ashleigh/japan.jpg" },
        { topic: "Knees", type: "choice", multi: true, q: "Which of these surgeries did Ashleigh have?", options: ["ACL reconstruction", "Meniscus repair", "Meniscus trim", "Microfracture"], answer: [0, 1, 2, 3], art: "images/ashleigh/zimmer.jpg" },
        { topic: "Tits", type: "choice", q: "Which pair of tits attempted to break into Kevin McCallister's house?", options: ["Ant and Dec", "Bert and Ernie", "Harry and Marv", "Statler and Waldorf"], answer: 2, art: "images/ashleigh/ash-traps.jpg" },
        { topic: "Drinks", type: "about", person: "Ashleigh", q: "What is Ashleigh's favourite Christmas drink?", options: ["Baileys", "Mulled wine", "Snowball", "Prosecco"], answer: 1, art: "images/ashleigh/ash-cheers.jpg" },
        { topic: "Paralympics", type: "choice", q: "In wheelchair rugby, how many players per team are on court at once?", options: ["3", "4", "5", "7"], answer: 1, art: "images/ashleigh/wheelchair.jpg" },
        { topic: "UFC", type: "choice", q: "Who is the best UFC fighter of all time?", options: ["Conor McGregor", "Logan Paul", "Jon Jones", "Oleksandr Usyk"], answer: 2, art: "images/ashleigh/ash-camp.jpg" },
        { topic: "Tits", type: "choice", q: "What is the average bra size in the UK?", options: ["34B", "36C", "36DD", "38E"], answer: 2, art: "images/ashleigh/ash-results.jpg" },
      ],
    },

    // ------------------------------------------------------------------
    {
      title: "Spotify Wrapped",
      subtitle: "The top artists are in. Whose is whose?",
      time: 90,
      questions: [
        {
          type: "match", q: "🎧 Whose top artist is it? Drag each artist next to their person.",
          pairs: [
            ["Tim", "Bad Bunny", "images/people/tim.jpg"],
            ["Kate", "Khalid", "images/people/kate.jpg"],
            ["Hannah", "Miley Cyrus", "images/people/hannah.jpg"],
            ["Charlotte", "Rebecca Black", "images/people/charlotte.jpg"],
            ["Jamie", "Hans Zimmer", "images/people/jamie.jpg"],
            ["Ollie", "Tom Grennan", "images/people/ollie.jpg"],
            ["Lewis", "Olivia Rodrigo", "images/people/lewis.jpg"],
            ["Ashleigh", "Glass Animals", "images/people/ashleigh.jpg"],
          ],
        },
        {
          // the TV plays each song from clips/ (made from songs/ with: node tools/make-clips.js)
          // songs stay in this order; title is shown at the reveal (and to you on the remote)
          type: "match", q: "🔊 Whose song is it? One of them is THE IMPOSTER 🕵️", time: 300,
          pairs: [
            ["Charlotte", "Song 1", "images/people/charlotte.jpg", { clip: "clips/r7s1", song: "void", title: "Void · The Neighbourhood", start: 30, length: 25 }],
            ["Lewis", "Song 2", "images/people/lewis.jpg", { clip: "clips/r7s2", song: "mph", title: "MPH · Doechii", start: 30, length: 25 }],
            ["Jamie", "Song 3", "images/people/jamie.jpg", { clip: "clips/r7s3", song: "imperial march", title: "The Imperial March · John Williams", start: 0, length: 25 }],
            ["🕵️ The Imposter", "Song 4", null, { clip: "clips/r7s4", song: "climb", title: "The Climb · Miley Cyrus", start: 30, length: 25 }],
            ["Kate", "Song 5", "images/people/kate.jpg", { clip: "clips/r7s5", song: "back on 74", title: "Back on 74 · Jungle", start: 30, length: 25 }],
            ["Ashleigh", "Song 6", "images/people/ashleigh.jpg", { clip: "clips/r7s6", song: "rock music", title: "Rock Music · Charli xcx", start: 30, length: 25 }],
            ["Ollie", "Song 7", "images/people/ollie.jpg", { clip: "clips/r7s7", song: "cool calm", title: "Cool & Calm · Sticky Fingers", start: 30, length: 25 }],
            ["Tim", "Song 8", "images/people/tim.jpg", { clip: "clips/r7s8", song: "fei yu ching", title: "Yi Jian Mei · Fei Yu-ching", start: 30, length: 25 }],
          ],
        },
      ],
    },
  ],

  // ====================================================================
  //  PHYSICAL CHALLENGES: each one interrupts the quiz.
  //    after: [2, 5]  runs it straight after round 2, question 5
  //    (leave "after" out and it pops up at a random point instead)
  //
  //  Knockouts (one player out each round until one remains):
  //    reaction, tapfrenzy, shake, stopclock, shout
  //
  //  Tasks (done in the room; you drag everyone into order at the end):
  //    { type: "task", title: "...", task: "What to do", time: 60 }
  //    race: true  adds a DONE button on phones, so you can see who finished first
  //    image: "images/..."  a picture on the big screen while everyone gets ready
  //    skipReady: true   no Ready step: it starts the moment it comes up
  // ====================================================================
  challenges: [
    { type: "reaction", after: [3, 5], image: "images/people/hannah-reaction.jpg" },
    { type: "tapfrenzy", after: [5, 5], image: "images/ashleigh/tap-frenzy.jpg" },
    { type: "task", title: "Sock Race", task: "Bring the host a SOCK! 🧦", race: true, button: "I'VE GOT ONE", after: [4, 3], skipReady: true, image: "images/ashleigh/sock-hunt.jpg" },
    { type: "task", title: "Hide the Satsuma", task: "Hide a satsuma somewhere in this room while the host covers their eyes. NOT on your person! Then the host has 30 seconds to find them. The last one found wins.", time: 90, after: [1, 10] },
    // More ideas:
    // { type: "task", title: "Hat Trick", task: "Put something on your head that ISN'T a hat", race: true, button: "DONE" },
    // { type: "task", title: "Crack Up", task: "Make the host laugh. No touching.", time: 60 },
    // { type: "task", title: "Sprout Golf", task: "Get a sprout into a mug from the furthest distance", time: 60 },
  ],
};
