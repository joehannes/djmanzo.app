/**
 * System requirements: what djmanzo needs to run usefully and to run a whole
 * night reliably, per computer and per system, in every language the site
 * speaks (the packed languages' words are in `packs/<lang>.ts`). The numbers
 * were measured on djmanzo 0.105.0 for Linux and read from the shipped macOS
 * and Windows programs, 16 December 2026 (docs/WEBSITE.md, "System
 * requirements"); `measured` carries its own `<b>` and is drawn with
 * `{@html}`. The systems' names stay as their makers write them.
 */

import { carried, type Lang } from "./strings";

/** A line of the table: what it is, the least that runs usefully, what runs reliably. */
type Row = [string, string, string];
/** One system: its least, what runs it reliably, and what is worth knowing. */
type Os = { useful: string; reliable: string; note: string };

export interface RequirementWords {
  eyebrow: string;
  title: string;
  lead: string;
  useful: string;
  reliable: string;
  hw: string;
  bySystem: string;
  /** The link to this section beside each system's downloads. */
  link: string;
  rows: { cpu: Row; memory: Row; disk: Row; graphics: Row; screen: Row; sound: Row };
  os: { mac: Os; windows: Os; linux: Os };
  notes: [string, string, string, string];
  /** html */
  measured: string;
}

const en: RequirementWords = {
  eyebrow: "System requirements",
  title: "What it runs on",
  lead: "Two answers for every computer: the least that runs djmanzo usefully, for practice and a small party, and what carries a whole night reliably. Measured on the program DJs download, not guessed.",
  useful: "Runs usefully",
  reliable: "Runs reliably",
  hw: "The computer",
  bySystem: "By system",
  link: "System requirements",
  rows: {
    cpu: ["Processor", "64-bit, 2 cores: Intel or AMD (x86-64), or Apple silicon", "4 cores or more, from about 2015 on, or any Apple silicon"],
    memory: ["Memory", "8 GB", "16 GB"],
    disk: ["Free space", "3 GB", "10 GB, on an SSD"],
    graphics: ["Graphics", "Any; without acceleration the decks draw slowly", "Working acceleration: any built-in graphics of the last ten years"],
    screen: ["Screen", "1280 × 800", "1920 × 1080"],
    sound: ["Sound", "The computer's own output; split cue puts the headphones in one ear of a Y-cable", "A DJ controller with its own sound card, or an audio interface with four outputs"],
  },
  os: {
    mac: {
      useful: "macOS 10.15 Catalina on Intel, macOS 11 Big Sur on Apple silicon",
      reliable: "Apple silicon, on a current macOS",
      note: "On older Intel Macs the Karaoke build starts from macOS 10.13; timing lyrics by ear and voice commands need 10.15. AI stem separation runs on Apple silicon; Intel Macs use the built-in separator.",
    },
    windows: {
      useful: "Windows 10, 64-bit (x86-64)",
      reliable: "Windows 11, or Windows 10 kept up to date",
      note: "Built and packaged with every release, but nobody has run it on a Windows machine yet. WebView2 comes with Windows 11, and the installer fetches it where it is missing. No build for Windows on ARM.",
    },
    linux: {
      useful: "x86-64 with glibc 2.35 and WebKitGTK 4.1, such as Ubuntu 22.04 or newer",
      reliable: "A current Ubuntu LTS, with PipeWire",
      note: "Tested on Ubuntu 22.04, 24.04 and 26.04; Debian 12, Fedora 37, Linux Mint 21 and newer should work too, untested. Sound goes through ALSA, which PipeWire and PulseAudio both serve. No ARM build.",
    },
  },
  notes: ["Memory grows with what is on the decks: about 1 GB per deck for a ten-minute track, because the audio and its stems are held in memory.", "A new track is analysed and split into stems in the background, in about 20 seconds on four cores. Up to 2 GB of stems are kept on disk; speech models are an optional 32 to 574 MB.", "Timing lyrics by ear and voice commands need AVX2 on Intel and AMD (Intel Core from 2013, AMD from 2015). Many Celeron and Pentium laptops lack it; everything else runs without it.", "djmanzo plays without the internet. It needs it to download, to sign in and to fetch the optional models."],
  measured: "<b>How this was measured.</b> djmanzo 0.105.0 for Linux, on a 4-core 2.1 GHz Intel Xeon with 16 GB and no graphics card: about 0.4 GB idle and 5 GB with four ten-minute tracks loaded; a six-minute track ready in 20 seconds on four cores and 25 on two, while one core spent over a minute just reading two tracks into the library; two decks playing took 2% of one core, and drawing them without acceleration managed 8 frames a second. The macOS and Windows minimums are read from the shipped programs themselves. None of this proves how it sounds: the test machine has no sound card.",
};

const es: RequirementWords = {
  eyebrow: "Requisitos del sistema",
  title: "En qué funciona",
  lead: "Dos respuestas para cada ordenador: lo mínimo con lo que djmanzo resulta útil, para practicar y una fiesta pequeña, y lo que aguanta una noche entera sin fallar. Medido en el programa que descargan los DJ, no supuesto.",
  useful: "Funciona y sirve",
  reliable: "Funciona con fiabilidad",
  hw: "El ordenador",
  bySystem: "Por sistema",
  link: "Requisitos del sistema",
  rows: {
    cpu: ["Procesador", "64 bits, 2 núcleos: Intel o AMD (x86-64), o Apple silicon", "4 núcleos o más, de 2015 en adelante, o cualquier Apple silicon"],
    memory: ["Memoria", "8 GB", "16 GB"],
    disk: ["Espacio libre", "3 GB", "10 GB, en un SSD"],
    graphics: ["Gráficos", "Cualquiera; sin aceleración los platos se dibujan despacio", "Aceleración que funcione: cualquier gráfica integrada de los últimos diez años"],
    screen: ["Pantalla", "1280 × 800", "1920 × 1080"],
    sound: ["Sonido", "La salida del propio ordenador; el cue dividido lleva los auriculares a un oído con un cable en Y", "Un controlador DJ con tarjeta de sonido propia, o una interfaz de audio con cuatro salidas"],
  },
  os: {
    mac: {
      useful: "macOS 10.15 Catalina en Intel, macOS 11 Big Sur en Apple silicon",
      reliable: "Apple silicon, con un macOS actual",
      note: "En Macs Intel antiguos la versión Karaoke arranca desde macOS 10.13; sincronizar letras escuchando y los comandos de voz necesitan 10.15. La separación de stems con IA funciona en Apple silicon; los Mac Intel usan el separador integrado.",
    },
    windows: {
      useful: "Windows 10, 64 bits (x86-64)",
      reliable: "Windows 11, o Windows 10 al día",
      note: "Se compila y empaqueta en cada versión, pero aún nadie lo ha ejecutado en un equipo con Windows. WebView2 viene con Windows 11 y el instalador lo descarga donde falta. No hay versión para Windows en ARM.",
    },
    linux: {
      useful: "x86-64 con glibc 2.35 y WebKitGTK 4.1, como Ubuntu 22.04 o posterior",
      reliable: "Un Ubuntu LTS actual, con PipeWire",
      note: "Probado en Ubuntu 22.04, 24.04 y 26.04; Debian 12, Fedora 37, Linux Mint 21 y posteriores deberían funcionar, sin probar. El sonido va por ALSA, que sirven tanto PipeWire como PulseAudio. No hay versión para ARM.",
    },
  },
  notes: ["La memoria crece con lo que hay en los platos: cerca de 1 GB por plato con un tema de diez minutos, porque el audio y sus stems se guardan en memoria.", "Un tema nuevo se analiza y se separa en stems en segundo plano, en unos 20 segundos con cuatro núcleos. Se guardan hasta 2 GB de stems en disco; los modelos de voz son opcionales, de 32 a 574 MB.", "Sincronizar letras escuchando y los comandos de voz necesitan AVX2 en Intel y AMD (Intel Core desde 2013, AMD desde 2015). A muchos portátiles Celeron y Pentium les falta; todo lo demás funciona sin él.", "djmanzo suena sin internet. Lo necesita para descargar, para iniciar sesión y para bajar los modelos opcionales."],
  measured: "<b>Cómo se midió.</b> djmanzo 0.105.0 para Linux, en un Intel Xeon de 4 núcleos a 2,1 GHz con 16 GB y sin tarjeta gráfica: unos 0,4 GB en reposo y 5 GB con cuatro temas de diez minutos cargados; un tema de seis minutos listo en 20 segundos con cuatro núcleos y en 25 con dos, mientras que un solo núcleo pasó más de un minuto solo leyendo dos temas en la biblioteca; dos platos sonando usaron el 2 % de un núcleo, y dibujarlos sin aceleración dio 8 imágenes por segundo. Los mínimos de macOS y Windows se leen de los propios programas publicados. Nada de esto demuestra cómo suena: la máquina de prueba no tiene tarjeta de sonido.",
};

const pt: RequirementWords = {
  eyebrow: "Requisitos do sistema",
  title: "Onde ele roda",
  lead: "Duas respostas para cada computador: o mínimo para o djmanzo ser útil, para treinar e uma festa pequena, e o que segura uma noite inteira com confiança. Medido no programa que os DJs baixam, não chutado.",
  useful: "Roda e serve",
  reliable: "Roda com confiança",
  hw: "O computador",
  bySystem: "Por sistema",
  link: "Requisitos do sistema",
  rows: {
    cpu: ["Processador", "64 bits, 2 núcleos: Intel ou AMD (x86-64), ou Apple silicon", "4 núcleos ou mais, de 2015 em diante, ou qualquer Apple silicon"],
    memory: ["Memória", "8 GB", "16 GB"],
    disk: ["Espaço livre", "3 GB", "10 GB, em SSD"],
    graphics: ["Gráficos", "Qualquer um; sem aceleração os decks são desenhados devagar", "Aceleração funcionando: qualquer gráfico integrado dos últimos dez anos"],
    screen: ["Tela", "1280 × 800", "1920 × 1080"],
    sound: ["Som", "A saída do próprio computador; o cue dividido põe o fone em um ouvido com um cabo Y", "Uma controladora DJ com placa de som própria, ou uma interface de áudio com quatro saídas"],
  },
  os: {
    mac: {
      useful: "macOS 10.15 Catalina em Intel, macOS 11 Big Sur em Apple silicon",
      reliable: "Apple silicon, com um macOS atual",
      note: "Em Macs Intel antigos a versão Karaokê abre desde o macOS 10.13; sincronizar letras de ouvido e os comandos de voz precisam do 10.15. A separação de stems por IA roda em Apple silicon; Macs Intel usam o separador embutido.",
    },
    windows: {
      useful: "Windows 10, 64 bits (x86-64)",
      reliable: "Windows 11, ou Windows 10 atualizado",
      note: "É compilado e empacotado a cada versão, mas ninguém o rodou ainda num computador com Windows. O WebView2 vem com o Windows 11, e o instalador o baixa onde falta. Não há versão para Windows em ARM.",
    },
    linux: {
      useful: "x86-64 com glibc 2.35 e WebKitGTK 4.1, como o Ubuntu 22.04 ou mais novo",
      reliable: "Um Ubuntu LTS atual, com PipeWire",
      note: "Testado no Ubuntu 22.04, 24.04 e 26.04; Debian 12, Fedora 37, Linux Mint 21 e mais novos devem funcionar, sem teste. O som passa pelo ALSA, que o PipeWire e o PulseAudio atendem. Não há versão para ARM.",
    },
  },
  notes: ["A memória cresce com o que está nos decks: cerca de 1 GB por deck para uma faixa de dez minutos, porque o áudio e seus stems ficam na memória.", "Uma faixa nova é analisada e separada em stems em segundo plano, em uns 20 segundos com quatro núcleos. Até 2 GB de stems ficam guardados no disco; os modelos de voz são opcionais, de 32 a 574 MB.", "Sincronizar letras de ouvido e os comandos de voz precisam de AVX2 em Intel e AMD (Intel Core desde 2013, AMD desde 2015). Muitos notebooks Celeron e Pentium não têm; todo o resto roda sem ele.", "O djmanzo toca sem internet. Precisa dela para baixar, para entrar na conta e para buscar os modelos opcionais."],
  measured: "<b>Como foi medido.</b> djmanzo 0.105.0 para Linux, num Intel Xeon de 4 núcleos a 2,1 GHz com 16 GB e sem placa de vídeo: cerca de 0,4 GB parado e 5 GB com quatro faixas de dez minutos carregadas; uma faixa de seis minutos pronta em 20 segundos com quatro núcleos e em 25 com dois, enquanto um núcleo só levou mais de um minuto apenas lendo duas faixas para a biblioteca; dois decks tocando usaram 2% de um núcleo, e desenhá-los sem aceleração deu 8 quadros por segundo. Os mínimos de macOS e Windows vêm dos próprios programas publicados. Nada disso prova como soa: a máquina de teste não tem placa de som.",
};

const de: RequirementWords = {
  eyebrow: "Systemanforderungen",
  title: "Worauf es läuft",
  lead: "Zwei Antworten für jeden Rechner: das Mindeste, auf dem djmanzo sinnvoll läuft, zum Üben und für eine kleine Party, und was eine ganze Nacht zuverlässig trägt. Gemessen an dem Programm, das DJs herunterladen, nicht geschätzt.",
  useful: "Läuft sinnvoll",
  reliable: "Läuft zuverlässig",
  hw: "Der Rechner",
  bySystem: "Nach System",
  link: "Systemanforderungen",
  rows: {
    cpu: ["Prozessor", "64 Bit, 2 Kerne: Intel oder AMD (x86-64), oder Apple Silicon", "4 Kerne oder mehr, etwa ab 2015, oder jedes Apple Silicon"],
    memory: ["Arbeitsspeicher", "8 GB", "16 GB"],
    disk: ["Freier Speicher", "3 GB", "10 GB, auf einer SSD"],
    graphics: ["Grafik", "Beliebig; ohne Beschleunigung zeichnen sich die Decks langsam", "Funktionierende Beschleunigung: jede eingebaute Grafik der letzten zehn Jahre"],
    screen: ["Bildschirm", "1280 × 800", "1920 × 1080"],
    sound: ["Ton", "Der eigene Ausgang des Rechners; Split-Cue legt den Kopfhörer mit einem Y-Kabel auf ein Ohr", "Ein DJ-Controller mit eigener Soundkarte oder ein Audio-Interface mit vier Ausgängen"],
  },
  os: {
    mac: {
      useful: "macOS 10.15 Catalina auf Intel, macOS 11 Big Sur auf Apple Silicon",
      reliable: "Apple Silicon mit aktuellem macOS",
      note: "Auf älteren Intel-Macs startet der Karaoke-Build ab macOS 10.13; Texte nach Gehör timen und Sprachbefehle brauchen 10.15. KI-Stem-Trennung läuft auf Apple Silicon; Intel-Macs nutzen den eingebauten Trenner.",
    },
    windows: {
      useful: "Windows 10, 64 Bit (x86-64)",
      reliable: "Windows 11 oder ein aktuell gehaltenes Windows 10",
      note: "Mit jeder Version gebaut und verpackt, aber noch niemand hat es auf einem Windows-Rechner gestartet. WebView2 kommt mit Windows 11, und der Installer lädt es nach, wo es fehlt. Kein Build für Windows auf ARM.",
    },
    linux: {
      useful: "x86-64 mit glibc 2.35 und WebKitGTK 4.1, etwa Ubuntu 22.04 oder neuer",
      reliable: "Ein aktuelles Ubuntu LTS mit PipeWire",
      note: "Getestet auf Ubuntu 22.04, 24.04 und 26.04; Debian 12, Fedora 37, Linux Mint 21 und neuer sollten auch gehen, ungetestet. Der Ton läuft über ALSA, das PipeWire und PulseAudio beide bedienen. Kein ARM-Build.",
    },
  },
  notes: ["Der Speicher wächst mit dem, was auf den Decks liegt: etwa 1 GB pro Deck für einen zehnminütigen Track, weil Audio und Stems im Speicher gehalten werden.", "Ein neuer Track wird im Hintergrund analysiert und in Stems zerlegt, in etwa 20 Sekunden auf vier Kernen. Bis zu 2 GB Stems bleiben auf der Platte; Sprachmodelle sind optional, 32 bis 574 MB.", "Texte nach Gehör timen und Sprachbefehle brauchen AVX2 bei Intel und AMD (Intel Core ab 2013, AMD ab 2015). Vielen Celeron- und Pentium-Laptops fehlt es; alles andere läuft ohne.", "djmanzo spielt ohne Internet. Es braucht es zum Herunterladen, zum Anmelden und für die optionalen Modelle."],
  measured: "<b>So wurde gemessen.</b> djmanzo 0.105.0 für Linux, auf einem Intel Xeon mit 4 Kernen und 2,1 GHz, 16 GB und ohne Grafikkarte: etwa 0,4 GB im Leerlauf und 5 GB mit vier geladenen zehnminütigen Tracks; ein sechsminütiger Track war auf vier Kernen in 20 Sekunden fertig und auf zweien in 25, während ein einzelner Kern über eine Minute allein damit verbrachte, zwei Tracks in die Bibliothek einzulesen; zwei laufende Decks kosteten 2 % eines Kerns, und sie ohne Beschleunigung zu zeichnen schaffte 8 Bilder pro Sekunde. Die Mindestversionen für macOS und Windows sind aus den veröffentlichten Programmen selbst gelesen. Nichts davon beweist, wie es klingt: Der Testrechner hat keine Soundkarte.",
};

const fr: RequirementWords = {
  eyebrow: "Configuration requise",
  title: "Sur quoi ça tourne",
  lead: "Deux réponses pour chaque ordinateur, le minimum pour que djmanzo soit utile, pour s'entraîner et une petite fête, et ce qui tient une nuit entière sans faillir. Mesuré sur le programme que les DJ téléchargent, pas deviné.",
  useful: "Tourne et sert",
  reliable: "Tourne sans faillir",
  hw: "L'ordinateur",
  bySystem: "Par système",
  link: "Configuration requise",
  rows: {
    cpu: ["Processeur", "64 bits, 2 cœurs, Intel ou AMD (x86-64), ou Apple silicon", "4 cœurs ou plus, à partir de 2015 environ, ou n'importe quel Apple silicon"],
    memory: ["Mémoire", "8 Go", "16 Go"],
    disk: ["Espace libre", "3 Go", "10 Go, sur un SSD"],
    graphics: ["Graphismes", "N'importe lesquels, mais sans accélération les platines s'affichent lentement", "Une accélération qui marche, soit n'importe quelle puce graphique intégrée des dix dernières années"],
    screen: ["Écran", "1280 × 800", "1920 × 1080"],
    sound: ["Son", "La sortie de l'ordinateur lui-même, le cue partagé met le casque dans une oreille d'un câble en Y", "Un contrôleur DJ avec sa propre carte son, ou une interface audio à quatre sorties"],
  },
  os: {
    mac: {
      useful: "macOS 10.15 Catalina sur Intel, macOS 11 Big Sur sur Apple silicon",
      reliable: "Apple silicon, avec un macOS à jour",
      note: "Sur les anciens Mac Intel, la version Karaoké démarre dès macOS 10.13, mais caler les paroles à l'oreille et les commandes vocales demandent 10.15. La séparation des stems par IA tourne sur Apple silicon, les Mac Intel utilisent le séparateur intégré.",
    },
    windows: {
      useful: "Windows 10, 64 bits (x86-64)",
      reliable: "Windows 11, ou Windows 10 tenu à jour",
      note: "Compilé et empaqueté à chaque version, mais personne ne l'a encore lancé sur une machine Windows. WebView2 est fourni avec Windows 11, et l'installateur le télécharge là où il manque. Pas de version pour Windows sur ARM.",
    },
    linux: {
      useful: "x86-64 avec glibc 2.35 et WebKitGTK 4.1, comme Ubuntu 22.04 ou plus récent",
      reliable: "Un Ubuntu LTS actuel, avec PipeWire",
      note: "Testé sur Ubuntu 22.04, 24.04 et 26.04. Debian 12, Fedora 37, Linux Mint 21 et plus récents devraient marcher aussi, sans test. Le son passe par ALSA, que PipeWire et PulseAudio servent tous deux. Pas de version ARM.",
    },
  },
  notes: ["La mémoire grandit avec ce qui est sur les platines, environ 1 Go par platine pour un morceau de dix minutes, car l'audio et ses stems restent en mémoire.", "Un nouveau morceau est analysé et séparé en stems en arrière-plan, en 20 secondes environ sur quatre cœurs. Jusqu'à 2 Go de stems sont gardés sur le disque, et les modèles vocaux sont optionnels, de 32 à 574 Mo.", "Caler les paroles à l'oreille et les commandes vocales demandent AVX2 chez Intel et AMD (Intel Core depuis 2013, AMD depuis 2015). Beaucoup de portables Celeron et Pentium ne l'ont pas, et tout le reste tourne sans.", "djmanzo joue sans internet. Il en a besoin pour télécharger, se connecter et récupérer les modèles optionnels."],
  measured: "<b>Comment c'est mesuré.</b> djmanzo 0.105.0 pour Linux, sur un Intel Xeon 4 cœurs à 2,1 GHz avec 16 Go et sans carte graphique, environ 0,4 Go au repos et 5 Go avec quatre morceaux de dix minutes chargés. Un morceau de six minutes est prêt en 20 secondes sur quatre cœurs et en 25 sur deux, alors qu'un seul cœur a passé plus d'une minute rien qu'à lire deux morceaux dans la bibliothèque. Deux platines en lecture ont pris 2 % d'un cœur, et les afficher sans accélération donnait 8 images par seconde. Les minimums macOS et Windows sont lus dans les programmes publiés eux-mêmes. Rien de tout cela ne prouve comment ça sonne, la machine de test n'a pas de carte son.",
};

const it: RequirementWords = {
  eyebrow: "Requisiti di sistema",
  title: "Su cosa gira",
  lead: "Due risposte per ogni computer: il minimo con cui djmanzo è utile, per esercitarsi e per una festa piccola, e ciò che regge un'intera serata in modo affidabile. Misurato sul programma che i DJ scaricano, non stimato.",
  useful: "Gira ed è utile",
  reliable: "Gira in modo affidabile",
  hw: "Il computer",
  bySystem: "Per sistema",
  link: "Requisiti di sistema",
  rows: {
    cpu: ["Processore", "64 bit, 2 core: Intel o AMD (x86-64), oppure Apple silicon", "4 core o più, dal 2015 circa in poi, oppure qualsiasi Apple silicon"],
    memory: ["Memoria", "8 GB", "16 GB"],
    disk: ["Spazio libero", "3 GB", "10 GB, su un SSD"],
    graphics: ["Grafica", "Qualsiasi; senza accelerazione i deck si disegnano lentamente", "Accelerazione funzionante: qualsiasi grafica integrata degli ultimi dieci anni"],
    screen: ["Schermo", "1280 × 800", "1920 × 1080"],
    sound: ["Audio", "L'uscita del computer stesso; il cue diviso porta le cuffie in un orecchio con un cavo a Y", "Un controller DJ con scheda audio propria, oppure un'interfaccia audio con quattro uscite"],
  },
  os: {
    mac: {
      useful: "macOS 10.15 Catalina su Intel, macOS 11 Big Sur su Apple silicon",
      reliable: "Apple silicon, con un macOS aggiornato",
      note: "Sui vecchi Mac Intel la build Karaoke parte da macOS 10.13; sincronizzare i testi a orecchio e i comandi vocali richiedono 10.15. La separazione degli stem con l'IA gira su Apple silicon; i Mac Intel usano il separatore integrato.",
    },
    windows: {
      useful: "Windows 10, 64 bit (x86-64)",
      reliable: "Windows 11, oppure Windows 10 tenuto aggiornato",
      note: "Viene compilato e impacchettato a ogni versione, ma nessuno l'ha ancora avviato su un computer Windows. WebView2 è incluso in Windows 11 e l'installer lo scarica dove manca. Nessuna build per Windows su ARM.",
    },
    linux: {
      useful: "x86-64 con glibc 2.35 e WebKitGTK 4.1, come Ubuntu 22.04 o successivo",
      reliable: "Un Ubuntu LTS attuale, con PipeWire",
      note: "Provato su Ubuntu 22.04, 24.04 e 26.04; Debian 12, Fedora 37, Linux Mint 21 e successivi dovrebbero funzionare, non provati. L'audio passa da ALSA, servito sia da PipeWire sia da PulseAudio. Nessuna build ARM.",
    },
  },
  notes: ["La memoria cresce con ciò che è sui deck: circa 1 GB per deck per un brano di dieci minuti, perché l'audio e i suoi stem restano in memoria.", "Un brano nuovo viene analizzato e separato in stem in background, in circa 20 secondi con quattro core. Fino a 2 GB di stem restano sul disco; i modelli vocali sono facoltativi, da 32 a 574 MB.", "Sincronizzare i testi a orecchio e i comandi vocali richiedono AVX2 su Intel e AMD (Intel Core dal 2013, AMD dal 2015). Molti portatili Celeron e Pentium non l'hanno; tutto il resto gira senza.", "djmanzo suona senza internet. Ne ha bisogno per scaricare, per accedere e per prendere i modelli facoltativi."],
  measured: "<b>Come è stato misurato.</b> djmanzo 0.105.0 per Linux, su un Intel Xeon a 4 core da 2,1 GHz con 16 GB e senza scheda grafica: circa 0,4 GB a riposo e 5 GB con quattro brani da dieci minuti caricati; un brano da sei minuti pronto in 20 secondi con quattro core e in 25 con due, mentre un solo core ha impiegato più di un minuto solo per leggere due brani nella libreria; due deck in riproduzione hanno usato il 2% di un core, e disegnarli senza accelerazione dava 8 fotogrammi al secondo. I minimi di macOS e Windows sono letti dai programmi pubblicati stessi. Niente di tutto questo dimostra come suona: la macchina di prova non ha una scheda audio.",
};

const ja: RequirementWords = {
  eyebrow: "動作環境",
  title: "動かせるマシン",
  lead: "どのパソコンにも二つの答えを。練習や小さなパーティーで djmanzo が役に立つ最低限と、一晩を通して安定して支えられる環境です。推測ではなく、DJ がダウンロードするプログラムそのもので測りました。",
  useful: "役に立つ最低限",
  reliable: "安定して使える環境",
  hw: "パソコン本体",
  bySystem: "システム別",
  link: "動作環境",
  rows: {
    cpu: ["プロセッサ", "64ビット・2コア：Intel または AMD（x86-64）、または Apple silicon", "4コア以上で2015年ごろ以降のもの、またはすべての Apple silicon"],
    memory: ["メモリ", "8 GB", "16 GB"],
    disk: ["空き容量", "3 GB", "SSD に 10 GB"],
    graphics: ["グラフィックス", "何でも可。ただしアクセラレーションがないとデッキの描画が遅くなります", "アクセラレーションが有効なこと：この10年の内蔵グラフィックスなら十分です"],
    screen: ["画面", "1280 × 800", "1920 × 1080"],
    sound: ["サウンド", "パソコン本体の出力。スプリットキューと Y 字ケーブルで片耳にヘッドホンを", "サウンドカード内蔵の DJ コントローラー、または4出力のオーディオインターフェース"],
  },
  os: {
    mac: {
      useful: "Intel は macOS 10.15 Catalina、Apple silicon は macOS 11 Big Sur",
      reliable: "最新の macOS を入れた Apple silicon",
      note: "古い Intel Mac ではカラオケ版が macOS 10.13 から動きます。耳で聞いて歌詞を合わせる機能と音声コマンドには 10.15 が必要です。AI による stem 分離は Apple silicon で動き、Intel Mac では内蔵の分離機能を使います。",
    },
    windows: {
      useful: "Windows 10（64ビット、x86-64）",
      reliable: "Windows 11、または更新を続けている Windows 10",
      note: "毎リリースでビルド・パッケージしていますが、まだ実際の Windows マシンで動かした人はいません。WebView2 は Windows 11 に入っており、ない場合はインストーラーが取得します。ARM 版 Windows 向けのビルドはありません。",
    },
    linux: {
      useful: "glibc 2.35 と WebKitGTK 4.1 のある x86-64。たとえば Ubuntu 22.04 以降",
      reliable: "PipeWire を使う最新の Ubuntu LTS",
      note: "Ubuntu 22.04・24.04・26.04 で確認済み。Debian 12、Fedora 37、Linux Mint 21 以降でも動くはずですが、未確認です。音は ALSA を通り、PipeWire と PulseAudio のどちらでも使えます。ARM 版はありません。",
    },
  },
  notes: ["メモリはデッキに載せた曲に応じて増えます。10分の曲で1デッキあたり約 1 GB。音声と stem をメモリに置くためです。", "新しい曲はバックグラウンドで解析と stem 分離が行われ、4コアなら約20秒で終わります。stem はディスクに最大 2 GB まで保存し、音声モデルは任意で 32〜574 MB です。", "耳で聞いて歌詞を合わせる機能と音声コマンドには、Intel と AMD では AVX2 が必要です（Intel Core は2013年以降、AMD は2015年以降）。Celeron や Pentium のノートには多くありませんが、それ以外の機能はすべて動きます。", "djmanzo はインターネットなしで再生できます。必要なのはダウンロード、サインイン、任意のモデルの取得のときだけです。"],
  measured: "<b>測り方</b>　Linux 版 djmanzo 0.105.0 を、4コア 2.1 GHz の Intel Xeon、メモリ 16 GB、グラフィックカードなしのマシンで計測。待機時は約 0.4 GB、10分の曲を4デッキに読み込むと 5 GB。6分の曲は4コアで20秒、2コアで25秒で準備でき、1コアでは2曲をライブラリに読み込むだけで1分以上かかりました。2デッキの再生はコア1つの2%で、アクセラレーションなしの描画は毎秒8フレームでした。macOS と Windows の最低条件は、配布しているプログラムそのものから読み取っています。どれも音の良さを証明するものではありません。テストマシンにはサウンドカードがないからです。",
};

export const REQUIREMENTS: Record<Lang, RequirementWords> = carried({ en, es, pt, de, fr, it, ja });
