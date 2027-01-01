import type { NewsArticle } from "./news";

export const padelmanieArticle: NewsArticle = {
  slug: "padelmanie-chodov",
  clubSlug: "padelmanie",
  publishedAt: "2027-01-01",
  modifiedAt: "2027-01-01",
  website: "https://padelmanie.cz/",
  imageUrl: "clubs/optimized/padelmanie-1200.webp",
  imageAlt: {
    cz: "Hráč padelu a rakety na modrém kurtu na snímku Padelmanie",
    en: "A padel player and rackets on a blue court in an image from Padelmanie",
    ua: "Гравець у падел і ракетки на синьому корті на зображенні Padelmanie"
  },
  sources: [
    {
      url: "https://padelmanie.cz/provozni-rad/",
      label: { cz: "Provozní řád haly", en: "Padelmanie house rules", ua: "Правила відвідування залу" }
    },
    {
      url: "https://booking.reservanto.cz/Modal/?id=24706&seg=1029&sId=113217&sIds=113217",
      label: { cz: "Rezervace kurtů a ceny", en: "Court bookings and prices", ua: "Бронювання кортів і ціни" }
    },
    {
      url: "https://padelmanie.cz/treninky/",
      label: { cz: "Tréninky Padelmanie", en: "Padelmanie coaching", ua: "Тренування в Padelmanie" }
    },
    {
      url: "https://padelpraha.co/padel-kurty/padelmanie-chodov",
      label: { cz: "Profil klubu na PadelPraha.co", en: "Club profile on PadelPraha.co", ua: "Профіль клубу на PadelPraha.co" }
    }
  ],
  translations: {
    cz: {
      category: "Představení klubu",
      title: "Padelmanie na Chodově – šest krytých kurtů, ceny a první návštěva",
      excerpt: "Šest krytých kurtů u TOP Hotelu Praha. Kolik stojí hra ve čtyřech, jak se rezervuje a co si vzít na první návštěvu.",
      intro: "Jestli chcete na Chodově hrát i v zimě, v areálu TOP Hotelu Praha najdete šest krytých kurtů v klimatizované hale. V kalendáři Reservanto jsme ověřili kurty 1 až 6. Pro osm hráčů hledejte dva kurty se stejným začátkem.",
      highlights: [
        { title: "Šest krytých kurtů", body: "Hala stojí v areálu TOP Hotelu Praha na adrese Blažimská 1781/4." },
        { title: "Od 750 Kč za hodinu", body: "Mezi 11:00 a 15:00 vychází hodina ve čtyřech na 187,50 Kč na hráče." },
        { title: "Hra a trénink", body: "Klub půjčuje vybavení a nabízí lekce i turnaje." }
      ],
      sections: [
        {
          title: "Kde halu najdete",
          paragraphs: [
            "Padelmanie je v areálu TOP Hotelu Praha na Chodově. Do navigace zadejte Blažimská 1781/4, Praha 4. Provozní řád uvádí běžnou otevírací dobu 7:00–22:00.",
            "Během svátků se mohou hodiny měnit. Pokud plánujete ranní nebo pozdní hru, řiďte se časy v rezervačním kalendáři pro vybraný den."
          ]
        },
        {
          title: "Kolik stojí kurt pro čtyři",
          paragraphs: [
            "Ve zkontrolovaném kalendáři vycházela hodina od 11:00 do 15:00 na 750 Kč za celý kurt. V ostatních hodinách to bylo 850 Kč. Ve čtyřech tedy zaplatíte 187,50 Kč nebo 212,50 Kč na osobu před případným půjčovným.",
            "Pronájem začíná na 60 minutách a prodlužuje se po půlhodinách. Provozní řád počítá s pěti minutami na vystřídání, takže hodinová rezervace znamená 55 minut hry. Konečnou cenu uvidíte v Reservantu."
          ]
        },
        {
          title: "Jak probíhá první návštěva",
          paragraphs: [
            "V Reservantu vyberte datum a čas. Po potvrzení si připravte QR kód k rezervaci. Klub ho používá k ověření rezervace a aktivaci světel na přiděleném kurtu.",
            "Vezměte si čisté sálové boty s podrážkou, která nezanechává stopy. Rakety a míče si podle webu klubu můžete půjčit na místě."
          ],
          clubLinkLabel: "Zobrazit volné termíny v Padelmanii"
        },
        {
          title: "Trénink nebo turnaj",
          paragraphs: [
            "Pokud začínáte, klub nabízí lekce s trenérem. Cena lekce podle webu zahrnuje i pronájem kurtu. Trénink má vlastní rezervaci.",
            "Na webu najdete také klubové turnaje včetně formátu Americano. Přihlášení a požadovanou úroveň si zkontrolujte u konkrétní akce."
          ]
        }
      ],
      sourceLabel: "Oficiální web Padelmanie",
      clubLinkLabel: "Padelmanie a volné termíny"
    },
    en: {
      category: "Club guide",
      title: "Padelmanie in Chodov – six indoor courts, prices and your first visit",
      excerpt: "Six indoor courts at TOP Hotel Praha. See what a game costs for four players, how to book, and what to bring.",
      intro: "Padelmanie has six courts in a climate-controlled hall at TOP Hotel Praha in Chodov. We checked courts 1 through 6 in Reservanto. If you’re bringing eight players, look for two courts with the same start time.",
      highlights: [
        { title: "Six indoor courts", body: "The hall is on the TOP Hotel Praha grounds at Blažimská 1781/4." },
        { title: "From 750 CZK an hour", body: "Between 11 a.m. and 3 p.m., four players sharing a court pay 187.50 CZK each." },
        { title: "Play or take a lesson", body: "The club rents equipment and offers coaching and tournaments." }
      ],
      sections: [
        {
          title: "Where to find the hall",
          paragraphs: [
            "Padelmanie is on the TOP Hotel Praha grounds in Chodov. Use Blažimská 1781/4, Prague 4, for directions. The club lists usual opening hours of 7 a.m. to 10 p.m.",
            "Holiday hours can vary. Check the booking calendar for the day you want, especially for an early or late game."
          ]
        },
        {
          title: "What a court costs for four",
          paragraphs: [
            "When we checked the calendar, a full court cost 750 CZK per hour from 11 a.m. to 3 p.m. and 850 CZK at other times. Split four ways, that’s 187.50 CZK or 212.50 CZK each before equipment rental.",
            "Bookings start at 60 minutes and run in half-hour increments. The club sets aside the last five minutes for changeover, so an hour booking gives you 55 minutes on court. Reservanto shows the final price."
          ]
        },
        {
          title: "What to expect on your first visit",
          paragraphs: [
            "Choose a date and time in Reservanto and keep the booking QR code handy. The club uses the code to verify the booking and turn on the lights for your court.",
            "Bring clean, non-marking indoor shoes. The club says rackets and balls are available to rent on site."
          ],
          clubLinkLabel: "Check Padelmanie availability"
        },
        {
          title: "Lessons and tournaments",
          paragraphs: [
            "The club offers coached sessions if you’re starting out. Padelmanie says the lesson price includes the court, and lessons have their own booking option.",
            "The club also lists tournaments on its website, including Americano events. Check the individual event for entry details and playing level."
          ]
        }
      ],
      sourceLabel: "Official Padelmanie website",
      clubLinkLabel: "See Padelmanie and available times"
    },
    ua: {
      category: "Огляд клубу",
      title: "Padelmanie в Ходові – шість критих кортів, ціни й перший візит",
      excerpt: "Шість критих кортів на території TOP Hotel Praha. Скільки коштує гра вчотирьох, як забронювати корт і що взяти із собою.",
      intro: "У Padelmanie шість кортів у залі з кондиціонуванням на території TOP Hotel Praha в Ходові. Ми перевірили корти з першого по шостий у Reservanto. Якщо вас восьмеро, шукайте два корти з однаковим часом початку.",
      highlights: [
        { title: "Шість критих кортів", body: "Зал розташований на території TOP Hotel Praha за адресою Blažimská 1781/4." },
        { title: "Від 750 Kč за годину", body: "З 11:00 до 15:00 година гри вчотирьох коштує 187,50 Kč з людини." },
        { title: "Гра й тренування", body: "У клубі можна орендувати спорядження, записатися на урок або зіграти в турнірі." }
      ],
      sections: [
        {
          title: "Де розташований зал",
          paragraphs: [
            "Padelmanie працює на території TOP Hotel Praha в Ходові. Для навігатора використовуйте адресу Blažimská 1781/4, Прага 4. Звичайні години роботи за правилами клубу – з 7:00 до 22:00.",
            "У святкові дні графік може змінюватися. Якщо плануєте ранкову або пізню гру, звірте час у календарі на потрібну дату."
          ]
        },
        {
          title: "Скільки коштує корт на чотирьох",
          paragraphs: [
            "На момент перевірки година оренди коштувала 750 Kč за весь корт з 11:00 до 15:00 та 850 Kč в інший час. На чотирьох це 187,50 або 212,50 Kč з людини без прокату спорядження.",
            "Мінімальне бронювання – 60 хвилин. Далі час додається по пів години. Клуб залишає останні п’ять хвилин на зміну гравців, тому годинне бронювання дає 55 хвилин гри. Остаточну ціну показує Reservanto."
          ]
        },
        {
          title: "Як підготуватися до першого візиту",
          paragraphs: [
            "Виберіть дату й час у Reservanto та збережіть QR-код бронювання. За допомогою коду клуб перевіряє бронювання й вмикає освітлення на вашому корті.",
            "Візьміть чисте взуття для залу з підошвою, що не залишає слідів. На сайті клубу зазначено, що ракетки та м’ячі можна орендувати на місці."
          ],
          clubLinkLabel: "Перевірити вільний час у Padelmanie"
        },
        {
          title: "Уроки й турніри",
          paragraphs: [
            "Для початківців є заняття з тренером. За інформацією клубу, у вартість уроку входить оренда корту. Уроки бронюють окремо.",
            "На сайті клубу також є розклад турнірів, зокрема у форматі Americano. Умови участі та потрібний рівень гри вказані в описі події."
          ]
        }
      ],
      sourceLabel: "Офіційний сайт Padelmanie",
      clubLinkLabel: "Переглянути клуб і вільний час"
    }
  }
};
