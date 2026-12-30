-- Invented programmes, so the screens have something to show after every `db reset`. The names, operators, amounts and
-- links are made up (docs/mockup/dane.js); real ones come from the import and never enter the repository.
--
-- Dates are counted from today, so the demo does not age. Every state of docs/DATA_MODEL.md section 3 is here.
-- There are no rows in status_change: the tests count them.

insert into grants.member_project (member_id, project_id)
select '00000000-0000-0000-0000-0000000000a2', p.id from grants.project p where p.code = 'kih'
on conflict do nothing;

create temporary table demo (
  key text, name text, operator text, kind text, country text, amount text, contribution text, aid text, who text,
  call_state text, deadline_in int, effort_days numeric, why text,
  blocker text, missing text, verification text, checked_ago int, has_doc boolean, fit int, value int, chance int);
insert into demo values
  ('OPP-8001-K', 'Zdrowie w Kodzie 2027', 'Fundacja Cyfrowe Zdrowie', 'Grant B+R', 'Polska', 'do 400 tys. zł', 'min. 20%', 'Pomoc de minimis', 'Mikro i małe firmy z gotowym prototypem', 'aktywny', 19, 12, 'Finansuje rozwój narzędzi AI dla dietetyków, czyli to, co i tak planujemy w tym roku.',
   'Trzeba opisać wyniki pilotażu z co najmniej jedną placówką', 'Czy limit de minimis wystarczy na całą kwotę', 'sprawdzone u operatora', 2, true, 5, 4, 3),
  ('OPP-8002-K', 'Pilotaż Miasto Zdrowia', 'Miasto Zielonogórz', 'Pilotaż', 'Polska', 'do 80 tys. zł', '0 zł', 'Zamówienie, bez pomocy publicznej', 'Firmy z działającym produktem', 'aktywny', 12, null, 'Płatny pilotaż w trzech przychodniach miejskich. Daje referencję od samorządu.',
   'Umowa wymaga wdrożenia w 60 dni', 'Ile pracy zajmie oferta; Czy przychodnie mają własny system', 'sprawdzone u operatora', 3, false, 4, 3, 3),
  ('OPP-8003-K', 'Bon na bezpieczeństwo danych', 'Regionalna Agencja Wsparcia Firm', 'Voucher', 'Mazowsze', 'do 50 tys. zł', '15%', 'Pomoc de minimis', 'Małe firmy z siedzibą na Mazowszu', 'aktywny', 26, 3, 'Mało pracy, a pokrywa audyt bezpieczeństwa, o który pytają placówki medyczne.',
   null, 'Lista dopuszczonych audytorów', 'sprawdzone u operatora', 2, true, 4, 2, 4),
  ('OPP-8004-K', 'MedStart Północ', 'Nordycki Klaster Zdrowia', 'Akcelerator', 'Skandynawia, zdalnie', 'Bez gotówki, mentoring i pilotaże', '0 zł', 'Brak', 'Zespoły z gotowym produktem cyfrowym', 'aktywny', 33, 4, 'Bez opłat i udziałów. Otwiera kontakt z sześcioma szpitalami.',
   'Około 20 spotkań w ciągu trzech miesięcy', null, 'sprawdzone u operatora', 4, false, 4, 2, 4),
  ('OPP-8005-K', 'Kompas Innowacji AI', 'Agencja Badań Stosowanych', 'Grant B+R', 'Polska i partner zagraniczny', '300 tys.–2 mln zł', 'min. 25%', 'Pomoc publiczna, nie de minimis', 'Firma z Polski z partnerem z innego kraju', 'aktywny', 44, 25, 'Największa kwota wśród programów, które pasują tematem.',
   'Potrzebny partner zagraniczny z 30–70% budżetu; Firma nie może być w trudnej sytuacji finansowej', 'Kto mógłby być partnerem', 'sprawdzone u operatora', 2, true, 5, 5, 1),
  ('OPP-8006-K', 'Nagroda Cyfrowy Pacjent', 'Targi Medica Nova', 'Konkurs', 'Niemcy', '30 tys. EUR dla zwycięzcy', 'Podróż na finał', 'Nagroda', 'Firmy do 5 lat', 'aktywny', 58, 2, 'Dwa dni pracy i brak zobowiązań. Finał na scenie przed kupującymi ze szpitali.',
   'Finał na miejscu, w maju', 'Czy zwracają koszty podróży', 'sprawdzone u operatora', 3, false, 4, 3, 2),
  ('OPP-8007-K', 'EuroPrevent, konkurs 3', 'Komisja Europejska (przykład)', 'Projekt UE', 'Unia Europejska', 'do 3 mln EUR na konsorcjum', '0–30%', 'Finansowanie unijne', 'Konsorcjum min. trzech krajów', 'aktywny', 79, 40, 'Temat to profilaktyka chorób dietozależnych, ale sami nie możemy złożyć wniosku.',
   'Trzeba dołączyć do konsorcjum jako partner', 'Kto prowadzi konsorcja w tym temacie', 'źródło wtórne', 9, true, 3, 5, 1),
  ('OPP-8008-K', 'Pożyczka Rozwój Cyfrowy', 'Fundusz Regionalny Wisła', 'Pożyczka', 'Polska', 'do 500 tys. zł, 3% rocznie', '0 zł', 'Pomoc de minimis', 'Firmy działające min. 12 miesięcy', 'stały', null, 6, 'Tańsza niż kredyt, z karencją 12 miesięcy.',
   'Wymaga dodatniego wyniku albo poręczenia', 'Jakie zabezpieczenie przyjmują', 'sprawdzone u operatora', 12, false, 2, 3, 2),
  ('OPP-8009-K', 'Most Zdrowia Berlin', 'Sieć Startów Europejskich', 'Wyjście za granicę', 'Niemcy', 'pakiet 100 tys. zł, w tym 20 tys. grantu', '0 zł', 'Pomoc de minimis', 'Spółki z kapitałem do 5 mln zł', 'aktywny', 21, 6, 'Miesiąc w Berlinie i spotkania z kasami chorych.',
   'Weksel jako zabezpieczenie umowy', null, 'sprawdzone u operatora', 1, true, 4, 3, 4),
  ('OPP-8010-K', 'Stypendium Założyciele Jutra', 'Fundacja Horyzonty', 'Stypendium', 'Świat', '100 tys. USD dla osoby', '0 zł', 'Brak', 'Założyciel jako osoba prywatna', 'aktywny', 47, 3, 'Dla osoby, nie spółki, więc nie zużywa limitu pomocy publicznej.',
   'Bardzo dużo zgłoszeń', 'Podatek od stypendium w Polsce', 'sprawdzone u operatora', 5, false, 3, 4, 1),
  ('OPP-8011-K', 'Kredyty chmurowe dla zdrowia', 'Dostawca chmury Nimbus', 'Kredyty i usługi', 'Świat', 'do 25 tys. USD w usługach', '0 zł', 'Brak', 'Startupy do 7 lat', 'stały', null, 1, 'Obniża koszt serwerów, jeśli przeniesiemy tam część systemu.',
   null, 'Czy dane pacjentów mogą być na tych serwerach', 'sprawdzone u operatora', 6, false, 3, 2, 5),
  ('OPP-8012-K', 'Akcelerator Klinika Jutra', 'Uniwersytet Medyczny Wschód', 'Akcelerator', 'Polska', '60 tys. zł grantu', '0 zł', 'Pomoc de minimis', 'Zespoły z produktem w testach', 'aktywny', 24, 5, 'Grant i dostęp do kliniki, w której można zbadać skuteczność.',
   null, null, 'sprawdzone u operatora', 3, false, 5, 3, 4),
  ('OPP-8013-K', 'Prototyp MedTech', 'Fundacja Nauka dla Firm', 'Grant B+R', 'Polska', 'do 250 tys. zł', '10%', 'Pomoc de minimis', 'Mikrofirmy', 'aktywny', 37, 15, 'Pokrywa rozwój modułu dla dietetyków.',
   'Potrzebny kosztorys na 12 miesięcy', null, 'sprawdzone u operatora', 3, true, 4, 4, 3),
  ('OPP-8014-K', 'Wizytówka Innowacji', 'Izba Gospodarcza Południe', 'Konkurs', 'Polska', '20 tys. zł i promocja', '0 zł', 'Nagroda', 'Firmy z nagrodzonym produktem', 'aktywny', -8, 2, 'Mała nagroda, dobra widoczność.',
   null, null, 'sprawdzone u operatora', 10, false, 3, 2, 3),
  ('OPP-8015-K', 'Profilaktyka 2028', 'Komisja Europejska (przykład)', 'Projekt UE', 'Unia Europejska', 'do 5 mln EUR na konsorcjum', '0–30%', 'Finansowanie unijne', 'Konsorcja', 'zapowiedziany', null, null, 'Nabór ruszy dopiero za rok, temat bliski naszemu.',
   'Warunków jeszcze nie ogłoszono', 'Data otwarcia', 'źródło wtórne', 9, false, 4, 5, 1),
  ('OPP-8016-K', 'Eksport Usług Medycznych', 'Agencja Handlu', 'Wyjście za granicę', 'Azja', 'do 150 tys. zł', '50%', 'Pomoc de minimis', 'Firmy z przychodem powyżej 1 mln zł', 'aktywny', 65, 10, 'Dopłata do targów i misji.',
   'Próg przychodu, którego nie spełniamy', null, 'sprawdzone u operatora', 7, false, 2, 2, 1),
  ('OPP-8017-K', 'Zielona Energia dla Wsi', 'Fundusz Klimatyczny', 'Grant', 'Polska', 'do 1 mln zł', '40%', 'Pomoc publiczna', 'Firmy z gmin wiejskich', 'aktywny', 70, 20, 'Temat nie pasuje do żadnego z produktów.',
   'Tylko instalacje odnawialne', null, 'sprawdzone u operatora', 4, false, 1, 3, 1),
  ('OPP-8018-K', 'Inkubator Podgórze Start', 'Park Naukowy Podgórze', 'Akcelerator', 'Podkarpacie', 'do 100 tys. zł', '15%', 'Pomoc de minimis', 'Firmy z siedzibą w regionie', 'aktywny', 29, 8, 'Pasuje tematem, ale wymaga siedziby w regionie.',
   'Siedziba i praca na Podkarpaciu', null, 'sprawdzone u operatora', 4, false, 3, 3, 1),
  ('OPP-8019-K', 'Dopłaty do szkoleń produkcyjnych', 'Urząd Pracy', 'Voucher', 'Mazowsze', 'do 16 tys. zł', '20%', 'Pomoc de minimis', 'Firmy zatrudniające na etat', 'aktywny', 16, 2, 'Szkolenia dla branż, w których nie działamy.',
   'Lista zawodów bez zdrowia i IT', null, 'źródło wtórne', 6, false, 1, 1, 2),
  ('OPP-8020-K', 'Szybka Ścieżka: Żywienie', 'Fundusz Badań i Rozwoju', 'Grant B+R', 'Polska', '500 tys.–3 mln zł', 'min. 30%', 'Pomoc publiczna', 'Firmy z zapleczem badawczym', 'aktywny', 9, 18, 'Temat żywienia klinicznego wprost w regulaminie.',
   'Wniosek wymaga planu badań na 24 miesiące', 'Czy partner naukowy jest obowiązkowy', 'sprawdzone u operatora', 2, false, 5, 5, 2),
  ('OPP-8021-K', 'Akcelerator HealthHub Zima', 'Park Technologiczny Odra', 'Akcelerator', 'Polska', 'do 45 tys. zł', '0 zł', 'Pomoc de minimis', 'Zespoły z prototypem', 'aktywny', 6, 2, 'Mało pracy i trzy miesiące mentoringu.',
   null, null, 'sprawdzone u operatora', 1, false, 4, 2, 4),
  ('OPP-8022-K', 'Granty na Dane Medyczne', 'Instytut Danych', 'Grant', 'Polska', 'do 200 tys. zł', '10%', 'Pomoc de minimis', 'Firmy i uczelnie', 'aktywny', 23, 9, 'Pasuje do modułu analizy wyników badań.',
   'Zgoda komisji bioetycznej', 'Czas oczekiwania na zgodę', 'sprawdzone u operatora', 3, false, 4, 4, 2),
  ('OPP-8023-K', 'Start Global: Czechy', 'Izba Handlu Morawy', 'Wyjście za granicę', 'Czechy', 'do 60 tys. zł', '20%', 'Pomoc de minimis', 'Małe firmy', 'aktywny', 30, 5, 'Blisko i podobny system opieki zdrowotnej.',
   null, 'Czy pokrywa tłumaczenia', 'sprawdzone u operatora', 4, false, 3, 3, 3),
  ('OPP-8024-K', 'Voucher na Prawo Medyczne', 'Kancelaria Publiczna Wzór', 'Voucher', 'Polska', 'do 15 tys. zł', '0 zł', 'Pomoc de minimis', 'Mikrofirmy', 'aktywny', 35, 1, 'Pokrywa opinię prawną o statusie wyrobu.',
   null, null, 'sprawdzone u operatora', 2, false, 4, 2, 5),
  ('OPP-8025-K', 'Konkurs Innowator Mazur', 'Region Jeziora', 'Konkurs', 'Polska', '50 tys. zł dla zwycięzcy', '0 zł', 'Nagroda', 'Firmy do 3 lat', 'aktywny', 38, 2, 'Krótki wniosek, lokalna promocja.',
   'Limit wieku firmy', 'Od kiedy liczą wiek firmy', 'sprawdzone u operatora', 6, false, 3, 2, 3),
  ('OPP-8026-K', 'Digital Food Lab', 'Sieć Food Europe', 'Projekt UE', 'Unia Europejska', 'do 60 tys. EUR', '0 zł', 'Finansowanie unijne', 'Małe firmy z UE', 'aktywny', 41, 10, 'Dofinansowanie dla pojedynczej firmy, bez konsorcjum.',
   null, 'Kurs i zaliczki', 'sprawdzone u operatora', 3, false, 5, 4, 2),
  ('OPP-8027-K', 'Dostępne Aplikacje', 'Fundusz Dostępności', 'Grant', 'Polska', 'do 120 tys. zł', '5%', 'Pomoc de minimis', 'Twórcy aplikacji', 'aktywny', 46, 7, 'Pokrywa dostosowanie aplikacji dla osób 60+.',
   null, null, 'sprawdzone u operatora', 5, false, 4, 3, 4),
  ('OPP-8028-K', 'Mentoring Kobiety w MedTech', 'Fundacja Równy Start', 'Akcelerator', 'Polska, zdalnie', 'Bez gotówki, mentoring', '0 zł', 'Brak', 'Zespoły z założycielką', 'aktywny', 50, 1, 'Jedno popołudnie pracy.',
   null, null, 'sprawdzone u operatora', 7, false, 3, 1, 4),
  ('OPP-8029-K', 'Badania Kliniczne dla MŚP', 'Agencja Kliniczna', 'Grant B+R', 'Polska', '1–4 mln zł', 'min. 40%', 'Pomoc publiczna', 'MŚP z partnerem klinicznym', 'aktywny', 55, 30, 'Dałby twardy dowód skuteczności.',
   'Wysoki wkład własny; Partner kliniczny', 'Czy wkład może być rzeczowy', 'sprawdzone u operatora', 4, false, 4, 5, 1),
  ('OPP-8030-K', 'Tydzień Innowacji Wiedeń', 'Miasto Naddunaj', 'Wyjście za granicę', 'Austria', 'Pokrywa podróż i stoisko', '0 zł', 'Brak', 'Firmy zdrowotne z UE', 'aktywny', 61, 2, 'Tani sposób na sprawdzenie rynku.',
   null, null, 'sprawdzone u operatora', 8, false, 3, 2, 3),
  ('OPP-8031-K', 'Etykieta Dobra Aplikacja', 'Rada Cyfrowego Zdrowia', 'Certyfikat', 'Polska', 'Bez gotówki', '2 tys. zł', 'Brak', 'Wydawcy aplikacji zdrowotnych', 'aktywny', 68, 6, 'Znak jakości przydatny w rozmowach z placówkami.',
   'Opłata za ocenę', null, 'sprawdzone u operatora', 9, false, 4, 3, 4),
  ('OPP-8032-K', 'Partnerstwa Szpitalne', 'Klaster Szpitali Zachód', 'Pilotaż', 'Polska', 'do 90 tys. zł', '0 zł', 'Zamówienie, bez pomocy publicznej', 'Dostawcy systemów', 'aktywny', 72, null, 'Dwa szpitale szukają narzędzi do żywienia.',
   null, 'Zakres pilotażu; Nakład pracy', 'źródło wtórne', 11, false, 4, 4, 2),
  ('OPP-8033-K', 'Kapitał na Rozwój', 'Fundusz Zalążkowy Brzeg', 'Inwestycja', 'Polska', 'do 1 mln zł', 'Udziały', 'Pomoc publiczna dla inwestora', 'Spółki kapitałowe', 'stały', null, 15, 'Szybka decyzja, ale kosztem udziałów.',
   'Oddajemy 10–15% udziałów', 'Wycena wejściowa', 'sprawdzone u operatora', 13, false, 2, 4, 3),
  ('OPP-8034-K', 'Program Partnerski Nimbus', 'Dostawca chmury Nimbus', 'Kredyty i usługi', 'Świat', 'do 5 tys. USD w usługach', '0 zł', 'Brak', 'Startupy', 'stały', null, 1, 'Dodatkowe środki na serwery.',
   null, null, 'sprawdzone u operatora', 14, false, 2, 1, 5),
  ('OPP-8035-K', 'Naukowiec w Firmie', 'Akademia Praktyki', 'Staż', 'Polska', 'Pensja doktoranta', '20%', 'Pomoc de minimis', 'Firmy współpracujące z uczelnią', 'aktywny', 84, 4, 'Rok pracy dietetyka klinicznego z dopłatą.',
   null, 'Kto jest pracodawcą', 'sprawdzone u operatora', 10, false, 4, 3, 3),
  ('OPP-8036-K', 'Klimat dla Szpitali', 'Fundusz Klimatyczny', 'Grant', 'Polska', 'do 2 mln zł', '30%', 'Pomoc publiczna', 'Szpitale', 'aktywny', 52, 25, 'Dla szpitali, nie dla dostawców.',
   'Wnioskodawcą musi być szpital', null, 'sprawdzone u operatora', 4, false, 1, 3, 1),
  ('OPP-8037-K', 'Turystyka Zdrowotna Tatry', 'Region Góry', 'Grant', 'Małopolska', 'do 300 tys. zł', '25%', 'Pomoc de minimis', 'Obiekty turystyczne', 'aktywny', 34, 10, 'Dla hoteli i sanatoriów.',
   'Trzeba prowadzić obiekt', null, 'sprawdzone u operatora', 5, false, 1, 2, 1),
  ('OPP-8038-K', 'Nabór usłyszany na konferencji', null, null, null, null, null, null, null, null, null, null, null,
   null, null, null, null, false, null, null, null),
  ('OPP-8039-K', 'Regionalny Bon na Cyfryzację', 'Region Dolina', 'Voucher', 'Polska', 'do 40 tys. zł', null, null, null, 'niepotwierdzony', null, 3, 'Pasuje, ale operator nie podał jeszcze terminu.',
   null, 'Termin naboru', 'źródło wtórne', 3, false, 4, 2, 4),
  ('OPP-8040-K', 'Zdrowe Miasta 2027', 'Sieć Miast', 'Pilotaż', 'Polska', 'do 70 tys. zł', '0 zł', null, 'Firmy z gotowym produktem', 'aktywny', 48, 6, 'Nabór przesunięto o miesiąc, więc wraca do oceny.',
   null, null, 'sprawdzone u operatora', 1, false, 4, 3, 3),
  ('OPP-8041-K', 'Fundusz Cichych Wynalazków', 'Fundacja Pomysł', 'Grant', 'Polska', 'do 30 tys. zł', '0 zł', null, 'Mikrofirmy', 'aktywny', -4, 3, 'Mały grant na dokumentację techniczną.',
   null, null, 'sprawdzone u operatora', 12, false, 3, 2, 3),
  ('OPP-8042-K', 'Targi Zdrowia Bałtyk', 'Izba Portowa', 'Wyjście za granicę', 'Litwa', 'do 20 tys. zł', '50%', null, 'Małe firmy', 'aktywny', 43, 4, 'Pasuje, ale rynek jest mały.',
   null, null, 'sprawdzone u operatora', 5, false, 3, 1, 4),
  ('OPP-8043-K', 'Laur Zdrowej Innowacji', 'Akademia Laurów', 'Konkurs', 'Polska', '40 tys. zł', '0 zł', null, 'Firmy z produktem na rynku', 'aktywny', 66, 3, 'Rok temu się nie udało, teraz rusza nowa edycja.',
   null, null, 'sprawdzone u operatora', 2, false, 4, 3, 3),
  ('OPP-8044-K', 'Mikrogranty dla Dietetyki', 'Towarzystwo Żywienia', 'Grant', 'Polska', '10 tys. zł', '0 zł', null, 'Firmy i organizacje', 'aktywny', -60, 2, 'Przyznane i rozliczone.',
   null, null, 'sprawdzone u operatora', 30, false, 4, 1, 5),
  ('OPP-8045-K', 'Telemedycyna w Szkołach', 'Fundacja Uczeń', 'Pilotaż', 'Polska', 'do 65 tys. zł', '0 zł', null, 'Dostawcy aplikacji', 'aktywny', 39, 5, 'Dwadzieścia szkół i gotowa grupa użytkowników.',
   null, null, 'sprawdzone u operatora', 1, false, 4, 3, 3),
  ('OPP-8046-K', 'Horyzont Prewencji', 'Komisja Europejska (przykład)', 'Projekt UE', 'Unia Europejska', 'do 4 mln EUR na konsorcjum', null, null, null, 'zapowiedziany', null, null, 'Nabór zapowiedziany na przyszły rok.',
   null, null, 'źródło wtórne', 15, false, 3, 5, 1),
  ('OPP-8047-L', 'Srebrna Opieka, runda 2', 'Fundacja Dobry Wiek', 'Grant', 'Polska', 'do 120 tys. zł', '0 zł', 'Brak na etapie pomysłu', 'Osoby przed założeniem spółki', 'aktywny', 28, 8, 'Nie wymaga jeszcze spółki. Opieka nad seniorami jest tematem wiodącym.',
   'Trzeba pokazać rozmowy z min. 10 rodzinami', 'Kto ma prawa do wyników', 'sprawdzone u operatora', 2, true, 5, 3, 3),
  ('OPP-8048-L', 'Wschodni Start', 'Platforma Wschód', 'Akcelerator', 'Polska Wschodnia', 'średnio 40 tys. zł', '0 zł', 'Pomoc de minimis', 'Zespoły przed rejestracją spółki', 'aktywny', 32, 5, 'Pół roku inkubacji i grant na start.',
   'Spółka musi potem powstać w regionie', null, 'sprawdzone u operatora', 2, false, 4, 3, 4),
  ('OPP-8049-L', 'Teleopieka w Gminach', 'Region Centrum', 'Projekt regionalny', 'Łódzkie', 'do 900 tys. zł', '10%', 'Zależy od roli', 'Gmina z partnerem technologicznym', 'aktywny', 55, 30, 'Możemy wejść jako partner technologiczny gminy.',
   'Wniosek składa gmina', 'Która gmina szuka partnera', 'sprawdzone u operatora', 5, false, 4, 5, 2),
  ('OPP-8050-L', 'Laboratorium Długowieczności', 'Uczelnia Zdrowia', 'Akcelerator', 'Zdalnie', 'Bez gotówki, badania z seniorami', '0 zł', 'Brak', 'Zespoły z pomysłem', 'aktywny', 40, 3, 'Dostęp do panelu 200 seniorów, z którymi można przetestować pomysł.',
   null, null, 'sprawdzone u operatora', 3, false, 4, 2, 4),
  ('OPP-8051-L', 'Domy Dziennego Pobytu', 'Region Północ', 'Projekt regionalny', 'Pomorskie', 'do 2 mln zł', '15%', 'Pomoc publiczna', 'Podmioty prowadzące placówki', 'aktywny', 61, 35, 'Dla operatorów placówek, nie dla dostawców technologii.',
   'Wymaga prowadzenia domu pomocy', null, 'sprawdzone u operatora', 5, false, 2, 4, 1),
  ('OPP-8052-L', 'Bezpieczny Dom Seniora', 'Fundacja Spokój', 'Grant', 'Polska', 'do 60 tys. zł', '0 zł', 'Brak', 'Organizacje i zespoły', 'aktywny', 17, 4, 'Pierwsze środki na prototyp czujnika.',
   null, 'Czy osoba prywatna może złożyć', 'sprawdzone u operatora', 3, false, 4, 3, 3),
  ('OPP-8053-L', 'Srebrna Gospodarka UE', 'Komisja Europejska (przykład)', 'Projekt UE', 'Unia Europejska', 'do 2 mln EUR na konsorcjum', '0–30%', 'Finansowanie unijne', 'Konsorcja', 'aktywny', 76, 35, 'Temat zgodny, ale potrzebne konsorcjum.',
   'Partnerzy z trzech krajów', null, 'źródło wtórne', 8, false, 4, 5, 1),
  -- Rows shaped like the real ones: topic words with commas, blockers in sentences, long amounts, missing parts.
  ('OPP-8055-K', 'Wiosenny Program Profilaktyki', null, 'konkurs', null, null, null, null, null, 'zapowiedziany', null, null, 'Temat bliski naszemu, ale operator podał tylko porę roku.',
   null, 'prawa IP, TRL, termin, kwota, nakład', 'źródło wtórne', 20, false, 3, null, 2),
  ('OPP-8056-K', 'Fundusz Wdrożeń w Przychodniach', 'Agencja Wdrożeń', 'grant', 'Polska', 'do 100 tys. zł na pierwszy etap, potem do 250 tys. zł na wdrożenie w co najmniej trzech przychodniach, wypłacane w transzach po odbiorze każdego etapu, a dla pięciu najlepszych projektów dodatkowo do 50 tys. zł na promocję i udział w targach', null, null, 'Firmy z umową z przychodnią', 'aktywny', 27, 5, 'Pieniądze na wdrożenia, które i tak planujemy.',
   'Potrzebna umowa z przychodnią podpisana przed złożeniem wniosku. Firma musi działać min. 2 lata, a liczy się dzień rejestracji.', 'prawa IP, zobowiązania, termin, wkład', 'odczytane u operatora', 5, false, 4, null, 3),
  ('OPP-8057-K', 'Laboratorium Zdrowych Miast', 'Sieć Miast', 'Pilotaż', 'Polska', 'do 55 tys. zł', '0 zł', null, 'Firmy z gotowym produktem', 'aktywny', 45, 6, 'Zaczęte jeszcze w arkuszu.',
   null, null, 'sprawdzone u operatora', 9, false, 4, 2, 3),
  ('OPP-8058-K', 'Zimowy Nabór Pomysłów', 'Fundacja Pomysł', 'Konkurs', 'Polska', '15 tys. zł', '0 zł', null, 'Mikrofirmy', 'zakończony', null, 2, 'Operator zamknął nabór przed czasem.',
   null, null, 'sprawdzone u operatora', 1, false, 3, 1, 3),
  ('OPP-8059-K', 'Kolej na Zdrowie', 'Fundusz Torowy', 'Grant', 'Polska', 'do 80 tys. zł', '20%', null, 'Przewoźnicy', 'aktywny', -12, 4, 'Dla przewoźników, nie dla nas.',
   'Trzeba prowadzić przewozy', null, 'sprawdzone u operatora', 15, false, 1, 2, 1),
  ('OPP-8054-L', 'Hackathon Długie Życie', 'Uczelnia Zdrowia', 'Konkurs', 'Polska', '25 tys. zł', '0 zł', 'Nagroda', 'Zespoły 2–5 osób', 'aktywny', 36, 2, 'Weekend pracy i sprawdzenie pomysłu.',
   null, null, 'sprawdzone u operatora', 2, false, 3, 2, 4);

insert into grants.opportunity (
  opp_no, name, operator, kind, country_text, call_state, deadline_on, value_text, contribution_text, state_aid_text,
  eligibility, missing_info, url, doc_url, verification, checked_on, effort_days)
select left(d.key, 8), d.name, d.operator, d.kind, d.country, d.call_state, private.today() + d.deadline_in, d.amount,
  d.contribution, d.aid, d.who, d.missing, case when d.operator is not null then 'https://example.test/' || lower(left(d.key, 8)) end,
  case when d.has_doc then 'https://example.test/' || lower(left(d.key, 8)) || '/regulamin.pdf' end,
  d.verification, private.today() - d.checked_ago, d.effort_days
from demo d;

insert into grants.item (
  project_id, item_type, legacy_key, title, opportunity_id, seed_status, seed_priority, sort_score, fit, value_score,
  chance, assessment, why, blocker, imported_at)
select p.id, 'program', d.key, d.name, o.id, 'decyzja', 'P2', d.fit * 10 + d.value + d.chance, d.fit, d.value, d.chance,
  case when d.fit is null then 'do sprawdzenia' when d.fit <= 2 then 'warunkowo' else 'tak' end, d.why, d.blocker,
  now() - interval '300 days'
from demo d
join grants.opportunity o on o.opp_no = left(d.key, 8)
join grants.project p on p.code = case right(d.key, 1) when 'K' then 'kih' else 'senior' end;

-- What Claude parked or turned down, and what people decided: key, status from the import, status from a person,
-- how many days ago, by whom, reason, question, who leads, submitted how many days ago, previous deadline and the
-- change of deadline in days from today, next step.
with decided (key, seed, status, ago, who, reason, question, lead, submitted_ago, previous_in, changed_ago, next_step) as (
  values
    ('OPP-8009-K', 'decyzja', 'zgoda', 0, 'czlonkini', null::text, null::text, null::text, null::int, null::int, null::int, null),
    ('OPP-8010-K', 'decyzja', 'zgoda', 2, 'czlonkini', null, null, null, null, null, null, null),
    ('OPP-8011-K', 'decyzja', 'wyjasnic', 1, 'czlonkini', null, 'Czy serwery są w Unii Europejskiej i czy podpisują umowę powierzenia danych?', null, null, null, null, null),
    ('OPP-8012-K', 'decyzja', 'przygotowanie', 4, 'wlascicielka', null, null, 'czlonkini', null, null, null, 'Zebrać listy poparcia od dwóch placówek'),
    ('OPP-8013-K', 'decyzja', 'przygotowanie', 6, 'wlascicielka', null, null, 'wlascicielka', null, null, null, 'Wysłać kosztorys do księgowości'),
    ('OPP-8014-K', 'decyzja', 'zlozone', 20, 'wlascicielka', null, null, 'czlonkini', 10, null, null, 'Wyniki ogłoszą w lutym'),
    ('OPP-8015-K', 'decyzja', 'obserwuje', 9, 'czlonkini', null, null, null, null, null, null, null),
    ('OPP-8016-K', 'decyzja', 'nie', 3, 'czlonkini', 'Nie spełniamy warunków', null, null, null, null, null, null),
    ('OPP-8017-K', 'nie', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8018-K', 'nie', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8019-K', 'nie', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8036-K', 'nie', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8037-K', 'nie', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8040-K', 'decyzja', 'obserwuje', 20, 'czlonkini', null, null, null, null, 18, 1, null),
    ('OPP-8042-K', 'decyzja', 'odpuszczone', 6, 'czlonkini', null, null, null, null, null, null, null),
    ('OPP-8043-K', 'decyzja', 'odrzucone', 200, 'wlascicielka', null, null, 'czlonkini', 210, -190, 8, null),
    ('OPP-8044-K', 'decyzja', 'przyznane', 40, 'wlascicielka', null, null, 'czlonkini', 65, null, null, null),
    ('OPP-8045-K', 'decyzja', 'wyjasnic', 3, 'czlonkini', null, 'Czy szkoły mają już zgody rodziców na przetwarzanie danych?', null, null, null, null, null),
    ('OPP-8046-K', 'obserwuje', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8050-L', 'decyzja', 'zgoda', 1, 'wlascicielka', null, null, null, null, null, null, null),
    ('OPP-8051-L', 'nie', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8057-K', 'przygotowanie', null, null, null, null, null, null, null, null, null, null),
    ('OPP-8059-K', 'nie', null, null, null, null, null, null, null, null, null, null)
), item as (
  update grants.item i set
    seed_status = d.seed, status = d.status, assessment = case when d.seed = 'nie' then 'nie' else i.assessment end,
    decided_at = now() - make_interval(days => d.ago), decided_by = by_whom.id, reason = d.reason,
    question = d.question, owner_id = lead.id, submitted_on = private.today() - d.submitted_ago,
    seed_next_step = d.next_step
  from decided d
  left join grants.member by_whom on by_whom.email = d.who || '@local.test'
  left join grants.member lead on lead.email = d.lead || '@local.test'
  where i.legacy_key = d.key
  returning i.opportunity_id, d.previous_in, d.changed_ago
)
update grants.opportunity o set
  previous_deadline_on = private.today() + item.previous_in,
  deadline_changed_at = now() - make_interval(days => item.changed_ago)
from item
where o.id = item.opportunity_id and item.changed_ago is not null;

insert into grants.opinion (item_id, author_id, body, created_at)
select i.id, m.id, v.body, now() - make_interval(days => v.ago)
from (values
  ('OPP-8001-K', 'czlonkini', 1, 'Pasuje tematem. Pilotaż mamy, ale trzeba go spisać.'),
  ('OPP-8009-K', 'czlonkini', 0, 'Proponuję wziąć. Mogę przygotować wniosek, zostaje podpis i weksel.'),
  ('OPP-8010-K', 'czlonkini', 2, 'Trzy dni pracy, a kwota duża. Proponuję spróbować.'),
  ('OPP-8047-L', 'wlascicielka', 2, 'Rozmowy z rodzinami można zrobić w dwa tygodnie.'),
  ('OPP-8050-L', 'wlascicielka', 1, 'Proponuję wziąć. Badania i tak musimy zrobić.')
) as v(key, who, ago, body)
join grants.item i on i.legacy_key = v.key
join grants.member m on m.email = v.who || '@local.test';

insert into grants.opinion (item_id, kind, body, asked_at, import_ref, created_at)
select i.id, 'odpowiedz', 'Tak. Regulamin mówi, że zgody zbiera organizator przed startem pilotażu.', i.decided_at, 'demo-1', now() - interval '1 day'
from grants.item i where i.legacy_key = 'OPP-8045-K';

-- An application filed a year ago in the first programme.
insert into grants.item (project_id, item_type, legacy_key, title, edition, seed_status, seed_submitted_on, related_item_id)
select i.project_id, 'zgloszenie', 'APP-8001', i.title, 'poprzednia edycja', 'odrzucone', private.today() - 340, i.id
from grants.item i where i.legacy_key = 'OPP-8001-K';

-- What the import gives besides programmes: a lead known only by name, a programme
-- somebody typed in before it had a number, a note about an earlier application, a deadline
-- in words, a call that has not opened yet with everything known about it, two applications without a programme and a
-- task, which no screen shows.
update grants.item set seed_owner = 'Osoba z arkusza' where legacy_key = 'OPP-8057-K';
update grants.item set former_key = 'OWN-0900' where legacy_key = 'OPP-8010-K';
update grants.item set application_note = 'Złożone w 2025 r. w pierwszym naborze, bez odpowiedzi.' where legacy_key = 'OPP-8056-K';
update grants.opportunity set scope = 'krajowy', deadline_note = 'Nabór ma ruszyć wiosną, dzień poda operator.' where opp_no = 'OPP-8055';
update grants.opportunity set deadline_note = 'Wnioski do godz. 12.00.' where opp_no = 'OPP-8056';
update grants.opportunity set opens_on = private.today() + 9, consortium_text = 'Wymagany partner z innego kraju', trl_text = 'TRL 4–7',
  obligations_text = 'Trwałość projektu przez 3 lata. Bez pomocy dla firm w trudnej sytuacji finansowej.' where opp_no = 'OPP-8005';
update grants.item set seed_next_step = 'Napisać do trzech klinik w Czechach' where legacy_key = 'OPP-8005-K';

insert into grants.item (project_id, item_type, legacy_key, title, edition, kind, seed_status, seed_submitted_on, seed_next_step)
select p.id, v.item_type, v.key, v.title, v.edition, v.kind, v.status, private.today() - v.submitted_ago, v.next_step
from (values
  ('zgloszenie', 'APP-8002', 'Sieć Aniołów Zdrowia', 'jesień', 'Inwestycja', 'zlozone', 35, 'Czekamy na zaproszenie do rozmowy'),
  ('zgloszenie', 'APP-8003', 'Nagroda Dobrej Praktyki', 'poprzednia edycja', 'Konkurs', 'wyjasnic', 400, null),
  ('zadanie', 'TASK-8001', 'Zebrać referencje od przychodni', null, null, 'otwarte', null, null)
) as v(item_type, key, title, edition, kind, status, submitted_ago, next_step)
join grants.project p on p.code = 'kih';

drop table demo;
