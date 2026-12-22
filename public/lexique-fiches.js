// Lexique : textes et dessins PROPOSÉS au professeur. Chargés seulement dans l'espace professeur.
// Un élève ne voit une fiche qu'une fois validée : elle est alors copiée dans la base (collection lexique).
// doute = ce que Seb doit surtout vérifier (jamais montré aux élèves).
export const FICHES = [
  { id: "sao", cat: "Pour commencer", titre: "Sao", sens: "« bras » ou « main »", texte: "Tu entendras ce mot tout le temps : Tan Sao, Pak Sao, Chi Sao… Le premier mot dit ce que fait le bras, « Sao » veut simplement dire que c'est le bras ou la main qui travaille." },

  { id: "siunimtao", cat: "Formes", titre: "Siu Nim Tao", sens: "« la petite idée »", texte: "La première forme : une suite de mouvements que tu fais seul, sans te déplacer. Tu y apprends la position, la ligne du centre et les gestes de base des bras. Fais-la lentement et détendu." },
  { id: "chumkiu", cat: "Formes", titre: "Chum Kiu", sens: "« chercher le pont »", texte: "La deuxième forme. Le « pont », c'est le contact entre tes bras et ceux du partenaire. Tu ajoutes les rotations du corps, les pas et les coups de pied." },
  { id: "biujee", cat: "Formes", titre: "Biu Jee", sens: "« les doigts qui piquent »", texte: "La troisième forme, pour les élèves avancés. Elle apprend à reprendre le centre quand tu es en mauvaise posture, avec des gestes directs du bout des doigts et des coudes." },

  { id: "tansao", cat: "Mouvements de bras", titre: "Tan Sao", sens: "« le bras qui s'étend »", texte: "Le bras avance, paume vers le ciel, coude bas. Le coup glisse le long de ton avant-bras au lieu de t'atteindre. Pousse vers l'avant, pas sur le côté." },
  { id: "bongsao", cat: "Mouvements de bras", titre: "Bong Sao", sens: "« le bras en aile »", texte: "Le coude monte et la main descend, comme une aile. Le bras cède sous la pression et la laisse passer. Garde l'épaule basse et la main détendue." },
  { id: "fooksao", cat: "Mouvements de bras", titre: "Fook Sao", sens: "« le bras qui contrôle »", texte: "Ton avant-bras se pose sur celui du partenaire, poignet plié et main relâchée. Tu sens ce qu'il fait et tu l'empêches d'avancer, sans appuyer fort." },
  { id: "paksao", cat: "Mouvements de bras", titre: "Pak Sao", sens: "« la main qui claque »", texte: "Une petite claque sèche avec la paume, pour dévier le bras du partenaire. Le geste est court : ta main ne suit pas son bras, elle revient tout de suite au centre." },
  { id: "lapsao", cat: "Mouvements de bras", titre: "Lap Sao", sens: "« la main qui tire »", texte: "Tu saisis l'avant-bras ou le poignet du partenaire et tu le tires d'un coup bref. Cela ouvre le passage pour ton autre main, qui frappe en même temps." },
  { id: "bilsao", cat: "Mouvements de bras", titre: "Bil Sao", sens: "« le bras qui pique »", texte: "Le bras part vers l'avant, doigts tendus, comme une flèche. Il passe entre toi et l'attaque et l'écarte en avançant. Il est utile contre un coup haut ou large." },

  { id: "chisao", cat: "Chi Sao", titre: "Chi Sao", sens: "« les bras collants »", texte: "L'exercice typique du Wing Tsun, à deux, les bras en contact. Tu apprends à sentir ce que fait le partenaire plutôt qu'à le deviner avec les yeux. Ce n'est pas un combat : reste souple." },
  { id: "danchisao", cat: "Chi Sao", titre: "Dan Chi Sao", sens: "« les bras collants, à une main »", texte: "Le Chi Sao avec un seul bras chacun. C'est par là que tu commences : chacun attaque et se défend à son tour, lentement, sans perdre le contact." },
  { id: "poonsao", cat: "Chi Sao", titre: "Poon Sao", sens: "« les bras qui roulent »", texte: "Le Chi Sao à deux bras, dans son mouvement de base. Les quatre bras roulent ensemble, en gardant le contact et une légère pression vers l'avant.", doute: "la différence entre Poon Sao et Luk Sao, telle que vous l'enseignez" },
  { id: "luksao", cat: "Chi Sao", titre: "Luk Sao", sens: "« rouler et attaquer »", texte: "Tu pars des bras qui roulent, comme en Poon Sao, avec plus de pression vers l'avant. Dès qu'un passage s'ouvre, ton bras avance tout seul.", doute: "la différence entre Poon Sao et Luk Sao, telle que vous l'enseignez" },

  { id: "fallingstep", cat: "Déplacements", titre: "Falling Step", sens: "« le pas tombant »", texte: "Tu laisses ton poids tomber vers l'avant en faisant le pas. Ta frappe arrive en même temps que ton pied se pose : c'est ton poids qui donne la force, pas ton bras.", doute: "l'explication du pas et le dessin" },
  { id: "pasarriere", cat: "Déplacements", titre: "Long Step Back", sens: "« le pas croisé arrière »", texte: "Tu recules en croisant : le pied avant passe derrière l'autre. Tu prends vite de la distance en restant face au partenaire.", doute: "quel pied bouge en premier, dans le texte et sur le dessin" },
  { id: "pasavant", cat: "Déplacements", titre: "Long Step", sens: "« le pas croisé avant »", texte: "Tu avances en croisant : le pied arrière passe devant l'autre. Tu couvres une grande distance en un seul pas pour rejoindre le partenaire.", doute: "quel pied bouge en premier, dans le texte et sur le dessin" },

  { id: "coupsdepied", cat: "Jambes et armes", titre: "Coups de pied bas", sens: "", texte: "En Wing Tsun, les coups de pied restent bas : tibia, genou, cuisse. Ils sont rapides, difficiles à voir et tu gardes ton équilibre. À l'entraînement, on contrôle toujours, surtout près du genou." },
  { id: "baton", cat: "Jambes et armes", titre: "Luk Dim Boon Kwun", sens: "« le bâton des six points et demi »", texte: "Le bâton long, une des deux armes du Wing Tsun. Il se travaille à un niveau avancé et renforce les jambes, le dos et la précision." },
  { id: "couteaux", cat: "Jambes et armes", titre: "Baat Jaam Dao", sens: "« les huit coups de couteau »", texte: "Les couteaux papillons, une paire de lames courtes. C'est la dernière étape du programme : on y retrouve beaucoup de gestes appris à mains nues.", doute: "l'orthographe : votre liste dit aussi « Bart Cham Dao »" },
];
