// Baza gry: SQLite w jednym obiekcie trwałym. Zapytania są natychmiastowe, a obiekt obsługuje je po kolei, więc dwa
// polecenia nigdy nie wydadzą tych samych pieniędzy.
export type Value = string | number | null
export type Sql = {
  all: <T>(query: string, ...values: Value[]) => T[]
  // Wszystko albo nic: błąd w środku cofa każdy zapis z tego kroku.
  atomic: <T>(job: () => T) => T
}

export const tables = [
  `CREATE TABLE IF NOT EXISTS profiles (
    player INTEGER PRIMARY KEY,
    channel TEXT,
    visible INTEGER NOT NULL DEFAULT 0
  )`,
  // subject to stały numer konta na platformie. wanted: nick z platformy, którego nie dało się przyjąć.
  `CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    platform TEXT NOT NULL,
    subject TEXT NOT NULL,
    nick TEXT,
    handle TEXT UNIQUE,
    wanted TEXT,
    born INTEGER,
    joined INTEGER NOT NULL,
    seen INTEGER NOT NULL,
    rules INTEGER NOT NULL DEFAULT 0,
    session INTEGER NOT NULL DEFAULT 1,
    hidden INTEGER NOT NULL DEFAULT 0,
    UNIQUE (platform, subject)
  )`,
  // state to rachunek jako JSON. Pozostałe kolumny są po to, żeby ranking liczył się w bazie.
  `CREATE TABLE IF NOT EXISTS accounts (
    player INTEGER NOT NULL,
    round TEXT NOT NULL,
    state TEXT NOT NULL,
    version INTEGER NOT NULL,
    cash REAL NOT NULL,
    tries INTEGER NOT NULL,
    out INTEGER,
    trades INTEGER NOT NULL,
    closed INTEGER NOT NULL,
    PRIMARY KEY (round, player)
  ) WITHOUT ROWID`,
  // Wszystko, na co może zadziałać cena. low i high to kursy, przy których trzeba zajrzeć do rachunku, a due to chwila,
  // na którą czeka polecenie. Pozycja przy kursie x jest warta max(0, a + b * x).
  `CREATE TABLE IF NOT EXISTS positions (
    player INTEGER NOT NULL,
    id TEXT NOT NULL,
    round TEXT NOT NULL,
    asset TEXT NOT NULL,
    a REAL,
    b REAL,
    night REAL,
    shift REAL,
    low REAL,
    high REAL,
    due INTEGER,
    PRIMARY KEY (player, id)
  ) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS positions_asset ON positions (asset)`,
  `CREATE TABLE IF NOT EXISTS trades (
    round TEXT NOT NULL,
    player INTEGER NOT NULL,
    number INTEGER NOT NULL,
    asset TEXT NOT NULL,
    long INTEGER NOT NULL,
    at INTEGER NOT NULL,
    end INTEGER NOT NULL,
    pnl REAL NOT NULL,
    trade TEXT NOT NULL,
    PRIMARY KEY (round, player, number)
  ) WITHOUT ROWID`,
  // Droga do rankingu: zamknięte pozycje i różne dni, w których się zamykały. dates to numery tych dni.
  `CREATE TABLE IF NOT EXISTS entries (
    round TEXT NOT NULL,
    player INTEGER NOT NULL,
    closed INTEGER NOT NULL,
    days INTEGER NOT NULL,
    dates TEXT NOT NULL,
    PRIMARY KEY (round, player)
  ) WITHOUT ROWID`,
  // Ostatnie ruchy wszystkich graczy.
  `CREATE TABLE IF NOT EXISTS feed (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player INTEGER NOT NULL,
    t INTEGER NOT NULL,
    move TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS prices (
    asset TEXT PRIMARY KEY,
    price REAL NOT NULL,
    at INTEGER NOT NULL,
    minute INTEGER NOT NULL,
    high REAL NOT NULL,
    low REAL NOT NULL
  ) WITHOUT ROWID`,
  // Ostatni kurs zakończonej rundy. Po nim zamykają się pozycje, których nikt nie zamknął.
  `CREATE TABLE IF NOT EXISTS finals (
    round TEXT NOT NULL,
    asset TEXT NOT NULL,
    price REAL NOT NULL,
    PRIMARY KEY (round, asset)
  ) WITHOUT ROWID`,
  // Konta z innych platform podłączone do konta w grze. Główne stoi w players, a jego kanał w profiles. hash to skrót
  // numeru konta, taki sam jak w gone.
  `CREATE TABLE IF NOT EXISTS links (
    platform TEXT NOT NULL,
    subject TEXT NOT NULL,
    player INTEGER NOT NULL,
    hash TEXT NOT NULL,
    channel TEXT,
    visible INTEGER NOT NULL DEFAULT 0,
    at INTEGER NOT NULL,
    PRIMARY KEY (platform, subject),
    UNIQUE (player, platform)
  ) WITHOUT ROWID`,
  // Skróty numeru i adresu odłączonego konta, do końca rundy, a po banie na czacie przez rok. Bez nich odłączona
  // platforma od razu otwierałaby drugie konto w grze.
  `CREATE TABLE IF NOT EXISTS parted (
    hash TEXT PRIMARY KEY,
    player INTEGER NOT NULL,
    until INTEGER NOT NULL
  ) WITHOUT ROWID`,
  // Skrót numeru usuniętego konta, do końca rundy.
  `CREATE TABLE IF NOT EXISTS gone (hash TEXT PRIMARY KEY, until INTEGER NOT NULL) WITHOUT ROWID`,
  // Po czym poznajemy, że to wciąż ta sama osoba. kind: mail (skrót potwierdzonego adresu e-mail),
  // mail-niepewny (platforma nie mówi, czy jest potwierdzony), siec (skrót adresu łącza) albo wspolny (organizator
  // zgodził się na drugie konto na tym samym urządzeniu). Adres z podłączonej platformy ma ją w nazwie, na przykład
  // mail.Twitch. Samych adresów tu nie ma.
  `CREATE TABLE IF NOT EXISTS seals (
    player INTEGER NOT NULL,
    kind TEXT NOT NULL,
    hash TEXT NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (player, kind)
  ) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS seals_hash ON seals (kind, hash)`,
  // Gotowe rankingi: bieżący i zamknięte rundy.
  `CREATE TABLE IF NOT EXISTS boards (
    round TEXT PRIMARY KEY,
    at INTEGER NOT NULL,
    until INTEGER NOT NULL,
    body TEXT NOT NULL
  ) WITHOUT ROWID`,
]
