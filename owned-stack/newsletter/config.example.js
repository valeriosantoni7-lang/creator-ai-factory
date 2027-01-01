// Everything that is yours. Copy to config.js.
export default {
  sender: { email: "hello@example.com", name: "Your Name" },
  replyTo: "hello@example.com",
  base: "https://news.example.com",            // where this Worker answers
  sites: ["https://example.com"],              // pages allowed to use the form
  address: "Your Name, Street 1, 1200 City",   // postal address: required in most countries
  privacy: "https://example.com/privacy",
  accent: "#C81E28",
  languages: ["en", "it"],                     // the first one is the default
  // The welcome sequence: days are counted from the confirmation. One text per language, plain text is made from the same source.
  sequence: [
    { id: "welcome", day: 0, en: { subject: "Here is your guide", text: "Hi {{name|there}},\n\nhere it is: [Download the guide](https://example.com/guide.pdf)\n\nReply with one line: **what are you working on?**" },
      it: { subject: "Ecco la guida", text: "Ciao {{name|a te}},\n\neccola: [Scarica la guida](https://example.com/guide.pdf)\n\nRispondimi con una riga: **a che punto sei?**" } },
    { id: "tools", day: 3, en: { subject: "Two free tools", text: "Hi {{name|there}},\n\n- the calculator\n- the checklist" },
      it: { subject: "Due strumenti gratuiti", text: "Ciao {{name|a te}},\n\n- il calcolatore\n- la checklist" } },
  ],
};
