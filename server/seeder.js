const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Quiz = require('./models/Quiz');
const User = require('./models/User');

dotenv.config();

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    process.exit(1);
  }
};

const predefinedQuizzes = [
  {
    title: "Cinematic Masterpieces",
    category: "Movies",
    difficulty: "Medium",
    questions: [
      { question: "Who directed the movie 'Inception'?", type: "MULTIPLE_CHOICE", options: ["Steven Spielberg", "Christopher Nolan", "Quentin Tarantino", "Martin Scorsese"], correctAnswer: "Christopher Nolan" },
      { question: "Which movie won the first Academy Award for Best Animated Feature?", type: "MULTIPLE_CHOICE", options: ["Shrek", "Toy Story", "Spirited Away", "Finding Nemo"], correctAnswer: "Shrek" },
      { question: "In 'The Matrix', what color pill does Neo take?", type: "MULTIPLE_CHOICE", options: ["Red", "Blue", "Green", "Yellow"], correctAnswer: "Red" },
      { question: "The movie 'Jurassic Park' was released in 1993.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "Darth Vader is Luke Skywalker's brother.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "What is the name of the hobbit played by Elijah Wood in the Lord of the Rings movies?", type: "MULTIPLE_CHOICE", options: ["Sam", "Merry", "Pippin", "Frodo"], correctAnswer: "Frodo" },
      { question: "Which actor plays Iron Man in the Marvel Cinematic Universe?", type: "MULTIPLE_CHOICE", options: ["Chris Evans", "Chris Hemsworth", "Robert Downey Jr.", "Mark Ruffalo"], correctAnswer: "Robert Downey Jr." },
      { question: "In the movie 'Finding Nemo', what type of fish is Nemo?", type: "MULTIPLE_CHOICE", options: ["Clownfish", "Blue Tang", "Angelfish", "Pufferfish"], correctAnswer: "Clownfish" },
      { question: "The Lord of the Rings movies are based on a novel by J.K. Rowling.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "Which movie features the song 'My Heart Will Go On'?", type: "MULTIPLE_CHOICE", options: ["Avatar", "Titanic", "The Bodyguard", "Gladiator"], correctAnswer: "Titanic" },
      { question: "What is the highest-grossing film of all time?", type: "MULTIPLE_CHOICE", options: ["Avatar", "Avengers: Endgame", "Titanic", "Star Wars: The Force Awakens"], correctAnswer: "Avatar" },
      { question: "Who played the Joker in the 2008 movie 'The Dark Knight'?", type: "MULTIPLE_CHOICE", options: ["Jared Leto", "Jack Nicholson", "Heath Ledger", "Joaquin Phoenix"], correctAnswer: "Heath Ledger" }
    ]
  },
  {
    title: "Science & Nature Explorer",
    category: "Science",
    difficulty: "Hard",
    questions: [
      { question: "What is the most abundant gas in the Earth's atmosphere?", type: "MULTIPLE_CHOICE", options: ["Oxygen", "Carbon Dioxide", "Nitrogen", "Hydrogen"], correctAnswer: "Nitrogen" },
      { question: "What is the chemical symbol for Gold?", type: "MULTIPLE_CHOICE", options: ["Au", "Ag", "Go", "Gl"], correctAnswer: "Au" },
      { question: "Who developed the theory of general relativity?", type: "MULTIPLE_CHOICE", options: ["Isaac Newton", "Niels Bohr", "Albert Einstein", "Galileo Galilei"], correctAnswer: "Albert Einstein" },
      { question: "How many planets are in our solar system?", type: "GUESS_NUMBER", options: [], correctAnswer: "8" },
      { question: "Water boils at 100 degrees Celsius at sea level.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What is the hardest natural substance on Earth?", type: "MULTIPLE_CHOICE", options: ["Gold", "Iron", "Diamond", "Quartz"], correctAnswer: "Diamond" },
      { question: "The human body has 206 bones.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What planet is known as the Red Planet?", type: "MULTIPLE_CHOICE", options: ["Venus", "Jupiter", "Mars", "Saturn"], correctAnswer: "Mars" },
      { question: "What is the center of an atom called?", type: "MULTIPLE_CHOICE", options: ["Electron", "Proton", "Nucleus", "Neutron"], correctAnswer: "Nucleus" },
      { question: "Dolphins are fish.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "What part of the plant conducts photosynthesis?", type: "MULTIPLE_CHOICE", options: ["Roots", "Stem", "Leaf", "Flower"], correctAnswer: "Leaf" },
      { question: "Light travels faster than sound.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" }
    ]
  },
  {
    title: "Ultimate Sports Trivia",
    category: "Sports",
    difficulty: "Medium",
    questions: [
      { question: "How many players are on a standard soccer team on the field?", type: "GUESS_NUMBER", options: [], correctAnswer: "11" },
      { question: "In which sport would you perform a 'slam dunk'?", type: "MULTIPLE_CHOICE", options: ["Volleyball", "Tennis", "Basketball", "Golf"], correctAnswer: "Basketball" },
      { question: "Which country has won the most FIFA World Cups?", type: "MULTIPLE_CHOICE", options: ["Germany", "Italy", "Argentina", "Brazil"], correctAnswer: "Brazil" },
      { question: "A perfect game in bowling is exactly 300 points.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "In tennis, what term is used for a score of zero?", type: "MULTIPLE_CHOICE", options: ["Nil", "Zero", "Love", "Blank"], correctAnswer: "Love" },
      { question: "The Olympics are held every how many years?", type: "GUESS_NUMBER", options: [], correctAnswer: "4" },
      { question: "Who holds the record for the most Olympic gold medals?", type: "MULTIPLE_CHOICE", options: ["Usain Bolt", "Michael Phelps", "Carl Lewis", "Mark Spitz"], correctAnswer: "Michael Phelps" },
      { question: "In American football, a touchdown is worth 6 points.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "Which golf tournament awards a green jacket to the winner?", type: "MULTIPLE_CHOICE", options: ["US Open", "The Open Championship", "The Masters", "PGA Championship"], correctAnswer: "The Masters" },
      { question: "Table tennis is also known as Ping-Pong.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "How many holes are played in an average round of golf?", type: "GUESS_NUMBER", options: [], correctAnswer: "18" }
    ]
  },
  {
    title: "Tech & Programming Fundamentals",
    category: "Technology",
    difficulty: "Medium",
    questions: [
      { question: "What does HTML stand for?", type: "MULTIPLE_CHOICE", options: ["Hyper Text Markup Language", "High Tech Machine Learning", "Hyper Transfer Mail Language", "Home Tool Markup Language"], correctAnswer: "Hyper Text Markup Language" },
      { question: "JavaScript is a compiled language.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "How many bits are in a single byte?", type: "GUESS_NUMBER", options: [], correctAnswer: "8" },
      { question: "Who is often called the world's first computer programmer?", type: "MULTIPLE_CHOICE", options: ["Alan Turing", "Ada Lovelace", "Charles Babbage", "Grace Hopper"], correctAnswer: "Ada Lovelace" },
      { question: "The first mechanical computer was invented by Charles Babbage.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What does 'HTTP' stand for?", type: "MULTIPLE_CHOICE", options: ["HyperText Transfer Protocol", "HyperText Transfer Provider", "HyperText Transmission Protocol", "HyperText Transmission Provider"], correctAnswer: "HyperText Transfer Protocol" },
      { question: "Python is named after a snake.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "Which company created the iPhone?", type: "MULTIPLE_CHOICE", options: ["Microsoft", "Google", "Apple", "Samsung"], correctAnswer: "Apple" },
      { question: "Linux is an open-source operating system.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What does 'CPU' stand for?", type: "MULTIPLE_CHOICE", options: ["Central Process Unit", "Computer Personal Unit", "Central Processor Unit", "Central Processing Unit"], correctAnswer: "Central Processing Unit" },
      { question: "SQL is used for what?", type: "MULTIPLE_CHOICE", options: ["Styling web pages", "Querying databases", "Creating graphics", "Writing operating systems"], correctAnswer: "Querying databases" }
    ]
  },
  {
    title: "World Geography Challenge",
    category: "Geography",
    difficulty: "Hard",
    questions: [
      { question: "What is the capital city of Australia?", type: "MULTIPLE_CHOICE", options: ["Sydney", "Melbourne", "Canberra", "Perth"], correctAnswer: "Canberra" },
      { question: "The Great Wall of China is visible from the Moon with the naked eye.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "How many continents are there on Earth?", type: "GUESS_NUMBER", options: [], correctAnswer: "7" },
      { question: "Which river is the longest in the world?", type: "MULTIPLE_CHOICE", options: ["Amazon", "Nile", "Yangtze", "Mississippi"], correctAnswer: "Nile" },
      { question: "Mount Everest is located in the Andes mountain range.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "Which country has the largest landmass?", type: "MULTIPLE_CHOICE", options: ["Canada", "China", "United States", "Russia"], correctAnswer: "Russia" },
      { question: "What is the smallest country in the world?", type: "MULTIPLE_CHOICE", options: ["Monaco", "Vatican City", "San Marino", "Liechtenstein"], correctAnswer: "Vatican City" },
      { question: "Africa is the largest continent.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "What desert covers much of northern Africa?", type: "MULTIPLE_CHOICE", options: ["Gobi", "Kalahari", "Sahara", "Mojave"], correctAnswer: "Sahara" },
      { question: "Japan consists of over 6,000 islands.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What is the capital of Canada?", type: "MULTIPLE_CHOICE", options: ["Toronto", "Vancouver", "Montreal", "Ottawa"], correctAnswer: "Ottawa" }
    ]
  },
  {
    title: "Music & Pop Culture",
    category: "Music",
    difficulty: "Medium",
    questions: [
      { question: "Which artist is known as the 'King of Pop'?", type: "MULTIPLE_CHOICE", options: ["Elvis Presley", "Michael Jackson", "Prince", "Freddie Mercury"], correctAnswer: "Michael Jackson" },
      { question: "The Beatles originally formed in London.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "How many strings does a standard guitar have?", type: "GUESS_NUMBER", options: [], correctAnswer: "6" },
      { question: "Which artist holds the record for most Grammy Awards won?", type: "MULTIPLE_CHOICE", options: ["Beyoncé", "Quincy Jones", "Georg Solti", "Alison Krauss"], correctAnswer: "Beyoncé" },
      { question: "Taylor Swift's first album was named '1989'.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "Who sang the hit song 'Shape of You'?", type: "MULTIPLE_CHOICE", options: ["Justin Bieber", "Ed Sheeran", "Shawn Mendes", "Charlie Puth"], correctAnswer: "Ed Sheeran" },
      { question: "Madonna's real name is Madonna Louise Ciccone.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "Which rock band was formed by Freddie Mercury, Brian May, Roger Taylor, and John Deacon?", type: "MULTIPLE_CHOICE", options: ["The Rolling Stones", "The Who", "Led Zeppelin", "Queen"], correctAnswer: "Queen" },
      { question: "Eminem's movie '8 Mile' is largely biographical.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What is the name of Beyoncé's fandom?", type: "MULTIPLE_CHOICE", options: ["Swifties", "Beliebers", "Beyhive", "Barbz"], correctAnswer: "Beyhive" }
    ]
  },
  {
    title: "Video Games & Esports",
    category: "Gaming",
    difficulty: "Easy",
    questions: [
      { question: "What is the best-selling video game console of all time?", type: "MULTIPLE_CHOICE", options: ["PlayStation 2", "Nintendo DS", "Nintendo Switch", "PlayStation 4"], correctAnswer: "PlayStation 2" },
      { question: "In Minecraft, the default player character's name is Steve.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What year was the original Super Mario Bros released for the NES in Japan?", type: "GUESS_NUMBER", options: [], correctAnswer: "1985" },
      { question: "Which game features a battle royale mode set on the map 'Erangel'?", type: "MULTIPLE_CHOICE", options: ["Fortnite", "Apex Legends", "PUBG", "Call of Duty: Warzone"], correctAnswer: "PUBG" },
      { question: "Sonic the Hedgehog is blue.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "What company developed the game 'Fortnite'?", type: "MULTIPLE_CHOICE", options: ["Valve", "Epic Games", "Riot Games", "Activision"], correctAnswer: "Epic Games" },
      { question: "The highest rank in 'Valorant' is Radiant.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "Who is the main protagonist in the 'Legend of Zelda' series?", type: "MULTIPLE_CHOICE", options: ["Zelda", "Link", "Ganon", "Mario"], correctAnswer: "Link" },
      { question: "In 'League of Legends', how many lanes are there on Summoner's Rift?", type: "GUESS_NUMBER", options: [], correctAnswer: "3" },
      { question: "The video game 'Tetris' was created in Russia.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" }
    ]
  },
  {
    title: "Food & Culinary Arts",
    category: "Food",
    difficulty: "Medium",
    questions: [
      { question: "What is the main ingredient in guacamole?", type: "MULTIPLE_CHOICE", options: ["Tomato", "Avocado", "Onion", "Lime"], correctAnswer: "Avocado" },
      { question: "Tomatoes are technically a fruit.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "True" },
      { question: "How many Michelin stars is the maximum a restaurant can receive?", type: "GUESS_NUMBER", options: [], correctAnswer: "3" },
      { question: "Which country is the origin of the cocktail 'Mojito'?", type: "MULTIPLE_CHOICE", options: ["Mexico", "Brazil", "Cuba", "Puerto Rico"], correctAnswer: "Cuba" },
      { question: "White chocolate contains solid cocoa.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "What type of pasta is shaped like little bows or butterflies?", type: "MULTIPLE_CHOICE", options: ["Penne", "Farfalle", "Fusilli", "Macaroni"], correctAnswer: "Farfalle" },
      { question: "Sushi traditionally means raw fish.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "Which nuts are used to make marzipan?", type: "MULTIPLE_CHOICE", options: ["Almonds", "Walnuts", "Pecans", "Cashews"], correctAnswer: "Almonds" },
      { question: "A 'croissant' originated in France.", type: "TRUE_FALSE", options: ["True", "False"], correctAnswer: "False" },
      { question: "What is the most consumed manufactured drink in the world?", type: "MULTIPLE_CHOICE", options: ["Coffee", "Beer", "Tea", "Coca-Cola"], correctAnswer: "Tea" }
    ]
  }
];

const importData = async () => {
  try {
    await connectDB();
    
    // Check if there is an admin/default user to attach quizzes to. If not, create one.
    let defaultUser = await User.findOne({ email: "admin@quizapp.com" });
    if (!defaultUser) {
      defaultUser = await User.create({
        name: "Quiz Admin",
        email: "admin@quizapp.com",
        password: "adminpassword123" // Will be hashed by pre-save
      });
    }

    // Clear existing quizzes to prevent duplicates if run multiple times
    await Quiz.deleteMany();

    // Map predefined quizzes to include createdBy
    const sampleQuizzes = predefinedQuizzes.map(quiz => {
      return { ...quiz, createdBy: defaultUser._id };
    });

    await Quiz.insertMany(sampleQuizzes);

    console.log('Database successfully seeded with predefined quizzes!');
    process.exit();
  } catch (error) {
    console.error(`${error}`);
    process.exit(1);
  }
};

importData();
