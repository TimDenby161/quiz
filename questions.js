// ============================================================
//  YOUR QUESTIONS — edit this file, commit, and push.
// ============================================================
//
//  Two kinds of question:
//
//  1) Multiple choice  — players tap an option
//     { type: "choice", q: "Question text?", options: ["A", "B", "C", "D"], answer: 1 }
//       answer = position of the right option, counting from 0
//       (0 = first, 1 = second, ...). 2 to 6 options.
//
//  2) Typed answer  — players type on their phone
//     { type: "text", q: "Question text?", accept: ["Main answer", "Other OK spelling"] }
//       Marking ignores capitals, punctuation, "the/a/an" and small typos.
//       Number answers must match exactly. You can also tap any answer
//       on the host screen to flip it between right and wrong.
//
//  Optional on any question:
//     time: 30            seconds for this question (default below)
//     image: "images/x.jpg"   a picture (put the file in the images folder)
//
// ============================================================

window.QUIZ = {
  title: "Quiz Night",
  defaultTime: 20,

  questions: [
    {
      type: "choice",
      q: "Which planet is known as the Red Planet?",
      options: ["Venus", "Mars", "Jupiter", "Saturn"],
      answer: 1,
    },
    {
      type: "text",
      q: "What is the capital of Australia?",
      accept: ["Canberra"],
      time: 30,
    },
    {
      type: "choice",
      q: "True or false: an octopus has three hearts.",
      options: ["True", "False"],
      answer: 0,
    },
    {
      type: "text",
      q: "Who painted the Mona Lisa?",
      accept: ["Leonardo da Vinci", "Da Vinci", "Leonardo"],
      time: 30,
    },
    {
      type: "choice",
      q: "How many players does each team have on the pitch in football?",
      options: ["9", "10", "11", "12"],
      answer: 2,
    },
  ],
};
