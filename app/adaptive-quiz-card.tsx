"use client";

import { useEffect, useMemo, useState } from "react";
import { getAccessToken } from "@/lib/chat-history";
import { getQuizUiText } from "@/lib/quiz-ui-i18n";

type Difficulty = "easy" | "medium" | "hard";

type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: Difficulty;
  subtopic?: string;
};

type QuizPack = {
  subject: string;
  topic: string;
  adaptiveDifficulty: Difficulty;
  questions: QuizQuestion[];
};

type Performance = {
  totalAttempts: number;
  correctAttempts: number;
  accuracy: number;
  averageScore: number;
  recentMistakes: Array<{
    subject: string;
    topic: string;
    question: string;
    feedback: string;
    score: number;
  }>;
  weakTopics: Array<{
    subject: string;
    topic: string;
    attempts: number;
    mistakes: number;
    accuracy: number;
  }>;
};

type Props = {
  signedIn: boolean;
  language: string;
  studentContext: string;
  sourceId: string;
  schoolClass: string;
  medium: string;
  chapterTest?: boolean;
  onQuotaUsed?: () => void;
  studyScope?: string;
  onQuizCompleted?: (id:string) => void;
};

async function parseJson(response: Response) {
  const raw = await response.text();
  let data: any = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error("Quiz response read nahi hua.");
  }
  if (!response.ok) throw new Error(data?.error || "Adaptive quiz failed.");
  return data;
}

const QUIZ_TOPICS: Record<string, string[]> = {
  "Science": ["Chemical Reactions and Equations", "Acids, Bases and Salts", "Life Processes", "Light: Reflection and Refraction", "Electricity", "Cell Structure", "Human Physiology"],
  "Mathematics": ["Real Numbers", "Polynomials", "Quadratic Equations", "Triangles", "Trigonometry", "Statistics", "Probability"],
  "Social Science": ["Nationalism in India", "Resources and Development", "Power Sharing", "Federalism", "Development", "Indian Constitution"],
  "English": ["Reading Comprehension", "Grammar", "Writing Skills", "Literature"],
  "History": ["Ancient India", "Medieval India", "Modern India", "Indian National Movement"],
  "Geography": ["Physical Geography", "Indian Geography", "Climate", "Rivers", "Resources"],
  "Polity": ["Constitution", "Fundamental Rights", "Parliament", "Judiciary", "Federalism"],
  "Economy": ["National Income", "Inflation", "Banking", "Budget", "Economic Development"],
  "CSAT": ["Comprehension", "Logical Reasoning", "Quantitative Aptitude", "Data Interpretation"]
};

const CLASS_TOPICS: Record<string, Record<string, string[]>> = {
  "Class 6": {
    "Science": ["Food: Where Does It Come From", "Components of Food", "Fibre to Fabric", "Sorting Materials and Groups", "Separation of Substances", "Changes Around Us", "Getting to Know Plants", "Body Movements", "The Living Organisms and Their Surroundings", "Motion and Measurement of Distance", "Light", "Electricity and Circuits", "Fun with Magnets", "Water", "Air Around Us", "Garbage In, Garbage Out", "The Wonderful World of Science", "Diversity in the Living World", "Mindful Eating: A Path to a Healthy Body", "Exploring Magnets", "Measurement of Length and Motion", "Materials Around Us", "Temperature and its Measurement", "A Journey through States of Water", "Methods of Separation in Everyday Life", "Living Creatures: Exploring their Characteristics", "Nature's Treasures", "Beyond Earth"],
    "Mathematics": ["Integers","Fractions","Decimals","Algebra","Ratio and Proportion","Symmetry","Data Handling","Patterns in Mathematics","Lines and Angles","Number Play","Data Handling and Presentation","Prime Time","Perimeter and Area","Playing with Constructions","The Other Side of Zero"],
    "English": ["Taro’s Reward", "The Quarrel", "An Indian-American Woman in Space: Kalpana Chawla", "A Different Kind of School", "Where Do All the Teachers Go?", "The Wonderful Words", "A Game of Chance", "Desert Animals", "The Banyan Tree", "A Tale of Two Birds", "The Friendly Mongoose", "The Shepherd’s Treasure", "Tansen", "The Monkey and the Crocodile", "The Wonder Called Sleep", "A Pact with the Sun"],
    "Social Science": ["Locating Places on the Earth", "Oceans and Continents", "Landforms and Life", "Timeline and Sources of History", "India, That Is Bharat", "The Beginnings of Indian Civilisation", "India's Cultural Roots", "Unity in Diversity", "Family and Community", "Grassroots Democracy", "The Value of Work", "Economic Activities Around Us"]
  },
  "Class 7": {
    "Science": ["The Ever-Evolving World of Science", "Exploring Substances: Acidic, Basic, and Neutral", "Electricity: Circuits and their Components", "The World of Metals and Non-metals", "Changes Around Us", "Adolescence", "Heat Transfer", "Time and Motion", "Life Processes in Animals", "Life Processes in Plants", "Light: Shadows and Reflections", "Earth, Moon and Sun"],
    "Mathematics": ["Integers", "Fractions and Decimals", "Data Handling", "Simple Equations", "Lines and Angles", "The Triangle and Its Properties", "Comparing Quantities", "Rational Numbers", "Perimeter and Area", "Algebraic Expressions", "Exponents and Powers", "Symmetry", "Large Numbers Around Us", "Arithmetic Expressions", "A Peek Beyond the Point", "Expressions Using Letter-Numbers", "Parallel and Intersecting Lines", "Number Play", "A Tale of Three Intersecting Lines", "Working with Fractions", "Geometric Constructions", "Finding Common Ground", "Another Peek Beyond the Point", "Connecting the Dots"],
    "Social Science": ["Geographical Diversity of India", "Understanding the Weather", "Climates of India", "New Beginnings: Cities and States", "The Rise of Empires", "The Age of Reorganisation", "The Gupta Era", "How the Land Becomes Sacred", "From the Rulers to the Ruled", "The Constitution of India", "From Barter to Money", "Markets Around Us"]
  },
  "Class 8": {
    "Science": ["Exploring the Investigative World of Science", "The Invisible Living World", "Health: The Ultimate Treasure", "Electricity: Magnetic and Heating Effects", "Exploring Forces", "Pressure, Winds, Storms and Cyclones", "Particulate Nature of Matter", "Elements, Compounds and Mixtures", "The Amazing World of Solutes, Solvents and Solutions", "Light: Mirrors and Lenses", "Keeping Time with the Skies", "How Nature Works in Harmony", "Our Home: Earth, a Unique Life Sustaining Planet"],
    "Mathematics": ["A Square and A Cube", "Power Play", "A Story of Numbers", "Quadrilaterals", "Number Play", "We Distribute, Yet Things Multiply", "Proportional Reasoning", "Fractions in Disguise", "The Baudhayana-Pythagoras Theorem", "Exploring Some Geometric Themes", "Data Handling"],
    "Social Science": ["Natural Resources and Their Use", "India's Political Map", "The Rise of the Marathas", "The Colonial Era", "India's Freedom Struggle", "The Parliamentary System", "The Judiciary", "Public Facilities", "Markets", "Economic Activities"]
  },
  "Class 11": {
    "Physics": ["Units and Measurement", "Motion in a Straight Line", "Motion in a Plane", "Laws of Motion", "Work, Energy and Power", "System of Particles and Rotational Motion", "Gravitation", "Mechanical Properties of Solids", "Mechanical Properties of Fluids", "Thermal Properties of Matter", "Thermodynamics", "Kinetic Theory", "Oscillations", "Waves"],
    "Chemistry": ["Some Basic Concepts of Chemistry", "Structure of Atom", "Classification of Elements and Periodicity in Properties", "Chemical Bonding and Molecular Structure", "Thermodynamics", "Equilibrium", "Redox Reactions", "Organic Chemistry: Some Basic Principles and Techniques", "Hydrocarbons"],
    "Biology": ["The Living World", "Biological Classification", "Plant Kingdom", "Animal Kingdom", "Morphology of Flowering Plants", "Anatomy of Flowering Plants", "Structural Organisation in Animals", "Cell: The Unit of Life", "Biomolecules", "Cell Cycle and Cell Division", "Photosynthesis in Higher Plants", "Respiration in Plants", "Plant Growth and Development", "Breathing and Exchange of Gases", "Body Fluids and Circulation", "Excretory Products and Their Elimination", "Locomotion and Movement", "Neural Control and Coordination", "Chemical Coordination and Integration"],
    "Mathematics": ["Sets", "Relations and Functions", "Trigonometric Functions", "Complex Numbers and Quadratic Equations", "Linear Inequalities", "Permutations and Combinations", "Binomial Theorem", "Sequences and Series", "Straight Lines", "Conic Sections", "Introduction to Three Dimensional Geometry", "Limits and Derivatives", "Statistics", "Probability"]
  },
  "Class 12": {
    "Physics": ["Electric Charges and Fields", "Electrostatic Potential and Capacitance", "Current Electricity", "Moving Charges and Magnetism", "Magnetism and Matter", "Electromagnetic Induction", "Alternating Current", "Electromagnetic Waves", "Ray Optics and Optical Instruments", "Wave Optics", "Dual Nature of Radiation and Matter", "Atoms", "Nuclei", "Semiconductor Electronics"],
    "Chemistry": ["Solutions", "Electrochemistry", "Chemical Kinetics", "The d- and f-Block Elements", "Coordination Compounds", "Haloalkanes and Haloarenes", "Alcohols, Phenols and Ethers", "Aldehydes, Ketones and Carboxylic Acids", "Amines", "Biomolecules"],
    "Biology": ["Sexual Reproduction in Flowering Plants", "Human Reproduction", "Reproductive Health", "Principles of Inheritance and Variation", "Molecular Basis of Inheritance", "Evolution", "Human Health and Disease", "Microbes in Human Welfare", "Biotechnology: Principles and Processes", "Biotechnology and its Applications", "Organisms and Populations", "Ecosystem", "Biodiversity and Conservation"],
    "Mathematics": ["Relations and Functions", "Inverse Trigonometric Functions", "Matrices", "Determinants", "Continuity and Differentiability", "Application of Derivatives", "Integrals", "Application of Integrals", "Differential Equations", "Vector Algebra", "Three Dimensional Geometry", "Linear Programming", "Probability"]
  },
  "Class 9": {
    "Science": ["Matter in Our Surroundings", "Is Matter Around Us Pure?", "Atoms and Molecules", "Structure of the Atom", "The Fundamental Unit of Life", "Tissues", "Motion", "Force and Laws of Motion", "Gravitation", "Work and Energy", "Sound"],
    "Mathematics": ["Number Systems", "Polynomials", "Coordinate Geometry", "Linear Equations in Two Variables", "Lines and Angles", "Triangles", "Quadrilaterals", "Circles", "Heron's Formula", "Surface Areas and Volumes", "Statistics"]
  },
  "Class 10": {
    "Science": ["Chemical Reactions and Equations", "Acids, Bases and Salts", "Metals and Non-metals", "Carbon and its Compounds", "Life Processes", "Control and Coordination", "How do Organisms Reproduce?", "Heredity", "Light: Reflection and Refraction", "The Human Eye and the Colourful World", "Electricity", "Magnetic Effects of Electric Current", "Our Environment"],
    "Mathematics": ["Real Numbers", "Polynomials", "Pair of Linear Equations in Two Variables", "Quadratic Equations", "Arithmetic Progressions", "Triangles", "Coordinate Geometry", "Introduction to Trigonometry", "Some Applications of Trigonometry", "Circles", "Areas Related to Circles", "Surface Areas and Volumes", "Statistics", "Probability"],
    "Social Science": ["Nationalism in Europe", "Nationalism in India", "Resources and Development", "Water Resources", "Agriculture", "Power Sharing", "Federalism", "Political Parties", "Development", "Sectors of the Indian Economy", "Money and Credit"]
  }
};

const UPSC_TOPICS: Record<string, Record<string, string[]>> = {
  "UPSC Prelims": {
    "History": ["Ancient India", "Medieval India", "Modern India", "Indian National Movement", "Art and Culture"],
    "Geography": ["Physical Geography", "Indian Geography", "World Geography", "Climatology", "Mapping"],
    "Polity": ["Constitution", "Fundamental Rights", "Parliament", "Judiciary", "Federalism", "Constitutional Bodies"],
    "Economy": ["National Income", "Inflation", "Banking", "Fiscal Policy", "Economic Development"],
    "Environment": ["Ecology", "Biodiversity", "Climate Change", "Conservation"],
    "Science & Technology": ["Space", "Biotechnology", "Information Technology", "Basic Science"]
  },
  "UPSC Mains": {
    "GS Paper I": ["Indian Heritage and Culture", "Modern Indian History", "World History", "Indian Society", "Geography"],
    "GS Paper II": ["Constitution", "Governance", "Social Justice", "International Relations"],
    "GS Paper III": ["Indian Economy", "Agriculture", "Science and Technology", "Environment", "Disaster Management", "Internal Security"],
    "GS Paper IV": ["Ethics and Human Interface", "Attitude", "Aptitude and Foundational Values", "Emotional Intelligence", "Probity in Governance", "Case Studies"],
    "Essay": ["Social Issues", "Governance", "Economy", "Philosophical Themes"]
  },
  "UPSC CSAT": {
    "CSAT": ["Reading Comprehension", "Logical Reasoning", "Analytical Ability", "Decision Making", "Basic Numeracy", "Data Interpretation"]
  }
};

export default function AdaptiveQuizCard({ signedIn, language, studentContext, sourceId, schoolClass, medium, chapterTest = false, onQuotaUsed, studyScope, onQuizCompleted }: Props) {
  const [topic, setTopic] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("studyTopic");
    const requestedClass = params.get("studyClass");
    const requestedSubject = params.get("studySubject");
    if (requested && requestedClass && schoolClass === `Class ${requestedClass}` && requestedSubject && CLASS_TOPICS[schoolClass]?.[requestedSubject]?.includes(requested)) {
      setSubject(requestedSubject);
      setTopic(requested);
    }
  }, [schoolClass]);

  const [subject, setSubject] = useState("Science");
  const [pack, setPack] = useState<QuizPack | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [performance, setPerformance] = useState<Performance | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [review, setReview] = useState<Record<number, boolean>>({});
  const [finished, setFinished] = useState(false);
  const [quizId,setQuizId] = useState("");
  const hindi = /hindi|हिन्दी|हिंदी/i.test(language);
  const [setNumber, setSetNumber] = useState(0);
  // Keep the in-progress quiz on this device when Android reloads the page after a call.
  const quizStorageKey = (chapterTest ? "genz-chapter-quiz-v1" : "genz-adaptive-quiz-v1") + (studyScope ? ":"+studyScope : "");
  const [restored, setRestored] = useState(false);
  const [restoreKey, setRestoreKey] = useState("");
  const currentRestoreKey = `${schoolClass}:${studentContext}:${language}:${medium}`;
  useEffect(() => {
    try {
      const raw = localStorage.getItem(quizStorageKey);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.schoolClass === schoolClass && saved.studentContext === studentContext && saved.language === language && saved.medium === medium &&
            saved.pack && Array.isArray(saved.pack.questions) && saved.pack.questions.length > 0) {
          setSubject(saved.pack.subject);
          setTopic(saved.pack.topic);
          setPack(saved.pack);
          setIndex(Math.max(0, Math.min(Number(saved.index) || 0, saved.pack.questions.length - 1)));
          setSelected(typeof saved.selected === "number" ? saved.selected : null);
          setResult(saved.result || null);
          setCorrectCount(Number(saved.correctCount) || 0);
          setReview(saved.review || {});
          setFinished(Boolean(saved.finished));
          setQuizId(typeof saved.quizId==="string"?saved.quizId:"");
          setSetNumber(Number(saved.setNumber) || 0);
        }
      }
    } catch { /* ignore corrupted browser state */ }
    setRestoreKey(currentRestoreKey);
    setRestored(true);
  }, [currentRestoreKey]);
  useEffect(() => {
    if (!restored || restoreKey !== currentRestoreKey) return;
    try {
      if (pack) localStorage.setItem(quizStorageKey, JSON.stringify({
        schoolClass, studentContext, language, medium, pack, index, selected, result, correctCount, setNumber, review, finished, quizId
      }));
    } catch { /* storage may be disabled */ }
  }, [restored, restoreKey, currentRestoreKey, schoolClass, studentContext, language, medium, pack, index, selected, result, correctCount, setNumber, review, finished, quizId]);
  const ui = getQuizUiText(studentContext, language);
  const examTopics = UPSC_TOPICS[studentContext];
  const classTopics = examTopics || CLASS_TOPICS[schoolClass];
  const availableSubjects = classTopics ? Object.keys(classTopics) : Object.keys(QUIZ_TOPICS);
  const availableTopics = classTopics ? (classTopics[subject] || []) : (QUIZ_TOPICS[subject] || []);
  const selectedSubject = availableSubjects.includes(subject) ? subject : availableSubjects[0];
  const selectedTopics = classTopics ? (classTopics[selectedSubject] || []) : (QUIZ_TOPICS[selectedSubject] || []);

  async function authHeaders(): Promise<Record<string, string>> {
    const token = signedIn ? await getAccessToken() : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async function loadPerformance() {
    if (!signedIn) {
      setPerformance(null);
      return;
    }

    try {
      const headers = await authHeaders();
      const response = await fetch("/api/practice", { headers, cache: "no-store" });
      const data = await parseJson(response);
      setPerformance(data?.performance || null);
    } catch {
      setPerformance(null);
    }
  }

  useEffect(() => {
    void loadPerformance();
    const handler = () => void loadPerformance();
    window.addEventListener("genz-learning-updated", handler);
    return () => window.removeEventListener("genz-learning-updated", handler);
  }, [signedIn]);

  async function generateQuiz(nextDifficulty?: Difficulty, requestedSetNumber?: number) {
    if (!topic.trim()) {
      setError("Please select a chapter or enter a topic.");
      return;
    }

    setBusy("generate");
    setError("");
    // Preserve the completed quiz until the next set has loaded successfully.

    try {
      const headers = await authHeaders();
      const payload = JSON.stringify({
        action: "generate_quiz",
        topic: topic.trim(),
        subject: selectedSubject,
        studentContext,
        schoolClass,
        language: chapterTest ? language : /hindi/i.test(medium) ? "Hindi" : language,
        chapterTest,
        setNumber: requestedSetNumber ?? setNumber,
        sourceId: sourceId || undefined,
        difficulty: nextDifficulty,
      });

      let response = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: payload,
      });

      if (!chapterTest && response.status >= 500) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        response = await fetch("/api/practice", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: payload,
        });
      }

      const data = await parseJson(response);
      if (chapterTest && (!Array.isArray(data.questions) || data.questions.length !== 10)) throw new Error("Complete chapter test unavailable.");
      setPack(data as QuizPack);
      setQuizId(typeof crypto.randomUUID==="function"?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2));
      setReview({});
      setFinished(false);
      if (chapterTest) onQuotaUsed?.();
      setIndex(0);
      setSelected(null);
      setResult(null);
      setCorrectCount(0);
      setSetNumber((requestedSetNumber ?? setNumber) + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quiz generate nahi hua.");
    } finally {
      setBusy("");
    }
  }

  const question = pack?.questions?.[index] || null;

  async function checkAnswer() {
    if (!pack || !question || selected === null || result || busy) return;
    const complete = () => {
      if (quizId && index === pack.questions.length-1 && pack.questions.slice(0,-1).every((_,i)=>typeof review[i]==="boolean")) onQuizCompleted?.(quizId);
    };

    setBusy("grade");
    setError("");

    // Guest quizzes do not save attempts; grade instantly using the generated answer key.
    if (!signedIn) {
      const correct = selected === question.correctIndex;
      setReview(previous => ({...previous,[index]:correct}));
      setResult({
        correct,
        feedback: correct ? "✅" : `✓ ${question.options[question.correctIndex]}`,
        explanation: question.explanation,
        nextDifficulty: correct
          ? question.difficulty === "easy" ? "medium" : "hard"
          : question.difficulty === "hard" ? "medium" : "easy",
      });
      if (correct) setCorrectCount((value) => value + 1);
      complete();
      setBusy("");
      return;
    }

    try {
      const headers = await authHeaders();
      const response = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          action: "grade_quiz",
          subject: pack.subject,
          topic: chapterTest && question.subtopic ? `${pack.topic} · ${question.subtopic}` : pack.topic,
          question: question.question,
          options: question.options,
          selectedIndex: selected,
          correctIndex: question.correctIndex,
          explanation: question.explanation,
          difficulty: question.difficulty,
          language,
          studentContext,
        }),
      });
      const data = await parseJson(response);
      setResult(data);
      setReview(previous => ({...previous,[index]:Boolean(data.correct)}));
      if (data.correct) setCorrectCount((value) => value + 1);
      complete();
      if (signedIn) {
        window.dispatchEvent(new Event("genz-learning-updated"));
        void loadPerformance();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Quiz answer check nahi hua.");
    } finally {
      setBusy("");
    }
  }

  function nextQuestion() {
    if (!pack) return;
    if (index < pack.questions.length - 1) {
      setIndex((value) => value + 1);
      setSelected(null);
      setResult(null);
      return;
    }

    if (chapterTest) { setFinished(true); return; }
    const next = result?.nextDifficulty as Difficulty | undefined;
    void generateQuiz(next, setNumber);
  }

  const progressText = useMemo(() => {
    if (!pack) return "";
    return `${ui.question} ${index + 1}/${pack.questions.length}`;
  }, [pack, index, ui.question]);

  return (
    <section className="adaptiveQuiz" aria-label="Adaptive quiz and mistake analysis">
      <div className="adaptiveQuizHead">
        <div>
          <span>{ui.eyebrow}</span>
          <h4>🎯 {chapterTest ? (hindi ? "10 सवालों का अध्याय टेस्ट" : "10-question Chapter Mock Test") : ui.title}</h4>
          <p>{chapterTest ? (hindi ? "अध्याय चुनें, टेस्ट दें और जिन अवधारणाओं में गलती हुई उन्हें दोहराएँ। एक टेस्ट बनाने पर एक चैट क्रेडिट।" : "Choose a chapter, take the test, and identify concepts to revise. One Chat credit per generated test.") : ui.description}</p>
        </div>
        {pack && <em>{ui.level[pack.adaptiveDifficulty]}</em>}
      </div>

      <div className="quizSetup">
          <p style={{margin:"0 0 8px"}}>{examTopics ? <>Exam: <strong>{studentContext}</strong> · Exam-wise topics</> : <>Selected class: <strong>{schoolClass}</strong>{!classTopics ? " · General topic suggestions (class-wise chapters coming soon)" : " · Suggested class topics (verify textbook edition)"}</>}</p>
          {!examTopics && <p style={{margin:"0 0 10px",fontSize:"0.88rem"}}>
            Chapter suggestions may differ by board, textbook edition and academic year. Confirm your chapter in the <a href="https://ncert.nic.in/textbook.php" target="_blank" rel="noopener noreferrer">official NCERT textbook catalogue</a>. You can type your exact chapter below.
          </p>}
          {pack && <p style={{margin:"8px 0",fontWeight:700}}>{/hindi/i.test(language) || /hindi/i.test(medium) ? "चल रहा क्विज़:" : "Current quiz:"} {pack.subject} · {pack.topic} · {index + 1}/{pack.questions.length}</p>}
          <label style={{fontWeight:700}}>{/hindi/i.test(language) || /hindi/i.test(medium) ? "1. विषय चुनें" : "1. Choose Subject"}</label>
          <select aria-label="Quiz subject" value={selectedSubject} onChange={(e) => {setSubject(e.target.value);setTopic("");}} style={{width:"100%",padding:12,borderRadius:10}}>
            {availableSubjects.map((name)=><option key={name} value={name}>{name}</option>)}
          </select>
          <label style={{fontWeight:700}}>{/hindi/i.test(language) || /hindi/i.test(medium) ? "2. अध्याय चुनें" : "2. Choose Topic"}</label>
          <select aria-label="Quiz topic" value={selectedTopics.includes(topic) ? topic : ""} onChange={(e)=>setTopic(e.target.value)} style={{width:"100%",padding:12,borderRadius:10}}>
            <option value="">{/hindi/i.test(language) || /hindi/i.test(medium) ? "अध्याय चुनें" : "Select a topic"}</option>
            {selectedTopics.map((name)=><option key={name} value={name}>{name}</option>)}
          </select>
          <input
            aria-label="Custom quiz topic (optional)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={/hindi/i.test(language) || /hindi/i.test(medium) ? "या अपना अध्याय लिखें" : "Or type your own topic (optional)"}
            maxLength={140}
          />
          <button type="button" onClick={() => void generateQuiz()} disabled={Boolean(busy) || (chapterTest && !restored)}>
            {busy === "generate" ? ui.generating : chapterTest ? (hindi ? "10 सवालों का टेस्ट शुरू करें" : "Start 10-question test") : pack ? (/hindi/i.test(language) || /hindi/i.test(medium) ? "नया क्विज़ शुरू करें" : "Start a new quiz") : ui.start}
          </button>
        </div>


      {question && pack && !finished && (
        <div className="quizQuestionCard">
          <div className="quizMeta">
            <strong>{progressText}</strong>
            <span>{ui.level[question.difficulty]}</span>
          </div>
          <p>{question.question}</p>
          <div className="quizOptions">
            {question.options.map((option, optionIndex) => {
              const isSelected = selected === optionIndex;
              const isCorrect = result && optionIndex === question.correctIndex;
              const isWrongSelected = result && isSelected && !isCorrect;
              const className = isCorrect
                ? "correct"
                : isWrongSelected
                  ? "wrong"
                  : isSelected
                    ? "selected"
                    : "";

              return (
                <button
                  type="button"
                  key={optionIndex}
                  className={className}
                  onClick={() => !result && setSelected(optionIndex)}
                  disabled={Boolean(result) || Boolean(busy)}
                >
                  <span>{String.fromCharCode(65 + optionIndex)}</span>
                  {option}
                </button>
              );
            })}
          </div>

          {!result ? (
            <button
              type="button"
              className="quizCheck"
              onClick={checkAnswer}
              disabled={selected === null || Boolean(busy)}
            >
              {busy === "grade" ? ui.checking : ui.check}
            </button>
          ) : (
            <div className={result.correct ? "quizResult correct" : "quizResult incorrect"}>
              <strong>{result.correct ? `✅ ${ui.correct}` : `🔁 ${ui.needsPractice}`}</strong>
              <p>{result.feedback}</p>
              {result.explanation && <small>{result.explanation}</small>}
              <button type="button" onClick={nextQuestion}>
                {index < pack.questions.length - 1 ? ui.nextQuestion : chapterTest ? (hindi ? "परिणाम देखें" : "View test result") : ui.nextSet}
              </button>
            </div>
          )}
        </div>
      )}

      {chapterTest && finished && pack && <div className="quizQuestionCard" aria-live="polite">
        <h3>{hindi ? "टेस्ट का परिणाम" : "Chapter test result"}</h3>
        <h2>{correctCount}/{pack.questions.length} · {Math.round(correctCount / pack.questions.length * 100)}%</h2>
        <p>{hindi ? "अध्याय" : "Chapter"}: {pack.topic}</p>
        <strong>{hindi ? "दोहराने योग्य अवधारणाएँ" : "Concepts to revise"}</strong>
        {Object.values(review).includes(false) ? <ul>{Array.from(new Set(pack.questions.filter((q,i)=>review[i] === false).map(q=>q.subtopic || pack.topic))).map(t=><li key={t}>{t}</li>)}</ul> : <p>{Object.keys(review).length === pack.questions.length ? (hindi ? "इस टेस्ट में सभी उत्तर सही हैं।" : "All answers in this test were correct.") : (hindi ? "इस टेस्ट के सभी उत्तर उपलब्ध नहीं हैं।" : "Some answer records are unavailable.")}</p>}
        {pack.questions.filter((q,i)=>review[i] === false).map(q=><details key={q.id} style={{margin:"8px 0"}}><summary>{q.question}</summary><p>{hindi ? "सही उत्तर" : "Correct answer"}: {q.options[q.correctIndex]}</p><p>{q.explanation}</p></details>)}
        <p style={{fontSize:12}}>{hindi ? "यह परिणाम केवल इस अभ्यास टेस्ट पर आधारित है, आधिकारिक परीक्षा का मूल्यांकन नहीं।" : "Based on this practice test only; not an official exam assessment."}</p>
      </div>}
      {pack && (
        <div className="quizScoreStrip">
          <span>{ui.currentSet}</span>
          <strong>{correctCount}/{index + (result ? 1 : 0)} {ui.correctCount}</strong>
        </div>
      )}

      {signedIn && performance && (
        <div className="mistakeAnalysis">
          <div className="mistakeStats">
            <div><span>{ui.attempts}</span><strong>{performance.totalAttempts}</strong></div>
            <div><span>{ui.accuracy}</span><strong>{performance.accuracy}%</strong></div>
            <div><span>{ui.avgScore}</span><strong>{performance.averageScore}</strong></div>
          </div>

          {performance.weakTopics.length > 0 && (
            <div className="mistakeBlock">
              <strong>{ui.weakTopics}</strong>
              {performance.weakTopics.filter((item) => item.subject === selectedSubject).slice(0, 4).map((item) => (
                <div key={`${item.subject}-${item.topic}`} className="weakPerformanceRow">
                  <span>{item.subject} · {item.topic}</span>
                  <em>{item.accuracy}% accuracy</em>
                </div>
              ))}
            </div>
          )}

          {performance.recentMistakes.length > 0 && (
            <div className="mistakeBlock">
              <strong>{ui.recentMistakes}</strong>
              {performance.recentMistakes.filter((item) => item.subject === selectedSubject).slice(0, 3).map((item, mistakeIndex) => (
                <div key={mistakeIndex} className="mistakeRow">
                  <span>{item.topic}</span>
                  <small>{item.question}</small>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!signedIn && (
        <small className="quizSignInHint">{ui.signInHint}</small>
      )}

      {error && <div className="practiceError"><span>{error}</span></div>}
    </section>
  );
}
