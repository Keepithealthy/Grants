# Instrukcja dla właściciela — Grants

**Stan: start dla dwóch osób.** W chmurze (Supabase) są prawdziwe dane, a decyzje zapisują się na stałe. Aplikacja
jest pod adresem <https://grants-alpha-orcin.vercel.app>, logujesz się adresem e-mail i hasłem.

**Nic jeszcze nie dzieje się samo.** Na pytania z „Nie wiem" Claude odpowiada, a programy dodane ręcznie uzupełnia dopiero
wtedy, gdy o to poprosisz w rozmowie. Wystarczy: „odpowiedz na pytania w Grantach". Sam zacznie to robić po następnym
etapie, razem ze Slackiem i codzienną kopią.

## Czym to jest

Miejsce, w którym zespół decyduje, na które programy finansowania startujemy — następca dashboardu „Programy
finansowania 2027". Kilka osób może pracować naraz, nic się nie nadpisuje, a historia decyzji i opinii zostaje.
Co dokładnie budujemy, opisuje `docs/SPEC.md`; zasady wyglądu są w `DESIGN.md`.

Dwa projekty, Keep It Healthy i Senior, dzielą jedną listę naborów. Fakty o naborze (termin, organizator, kwota) są
wpisane raz; każdy projekt ma własną ocenę i własną decyzję.

## Kto co widzi i może

Konta nie powstają same: konto dla nowej osoby zakładasz Ty i Ty dajesz jej dostęp do każdego projektu osobno. Projekt
bez dostępu wygląda dla tej osoby tak, jakby go nie było. Ty widzisz oba.

„Bierzemy" zatwierdzasz tylko Ty, i tylko Ty możesz to potem zmienić. Całą resztę może zrobić każdy, kto ma dostęp do
projektu: odrzucić, zadać pytanie, zaproponować, odłożyć na później, dopisać program albo opinię.

Jak dodać osobę albo zmienić jej dostęp, opisuje część „Nowa osoba".

## Ekrany

**Decyzje.** Po lewej kolejka: najpierw to, co trzeba zacząć najwcześniej. Obok nazwy widać, ile dni zostało do terminu,
a pod nią, do kiedy zacząć. Czerwony napis oznacza za mało czasu na przygotowanie, żółty, że zacząć trzeba w ciągu
tygodnia. Po prawej karta programu, na telefonie na całym ekranie. Przyciski decyzji stoją zawsze w tym samym miejscu: na
komputerze na górze karty, na telefonie na dole. Dalej jest ocena Claude, a pod nią termin, praca (to szacunek Claude dla
jednej osoby), kwota i warunki. Gdy wrócisz tu z innego ekranu, zaczniesz od programu, na którym skończyłeś; drugie
kliknięcie „Decyzje" prowadzi na początek kolejki.

Odpowiadasz na dwa pytania: „Dla nas?" i „Warto?". Odpowiedź, która jeszcze o coś pyta (powód, pytanie, kto prowadzi),
cofniesz, naciskając ją drugi raz. „Nie wiem" przekazuje pytanie Claude'owi. Po decyzji od razu otwiera się następny
program, a gdy kolejka się skończy, widać, ile czego dziś wybrano, a Ty przejdziesz stąd do propozycji, które czekają na
Twoją zgodę. Opinie widzi każdy, kto ma dostęp do projektu.

**Terminy.** Najbliższe 90 dni. Pasek to czas na przygotowanie, kreska to termin naboru, a jego data stoi obok nazwy. Na górze
to, co bierzemy, a termin już minął. Pod „W toku" napis „Bez terminu" liczy zgłoszenia, które przygotowujemy, a nikt nie wpisał
ich terminu. Na dole terminy dalsze niż 90 dni, nabory ciągłe, takie, których terminu jeszcze nie znamy, i te, które operator
już zamknął.

**W toku.** To, co bierzemy: kto prowadzi, na jakim etapie i jaki jest następny krok. Prowadzącego zmieniasz Ty, etap może
zmienić każdy. Gdy termin minie, a wniosek jest nadal w przygotowaniu, program trafia na górę, a w menu przy „W toku"
pojawia się czerwona liczba. Program z wynikiem znika stąd i jest w Programach, pod stanem „Zakończone".

**Programy.** Wszystkie programy i nasze zgłoszenia, z wyszukiwarką, także bez polskich liter. Gdy nic nie pasuje,
aplikacja podpowiada, w jakim stanie jest to, czego szukasz. Na telefonie stan wybiera się z listy. Można zaznaczyć kilka
i odrzucić je jednym powodem; przy więcej niż dwudziestu aplikacja prosi o drugie kliknięcie. „Cofnij" przywraca też
zaznaczenie, więc przy pomyłce wybierasz tylko inny powód. „Odrzucone przez Claude" pokazuje to, co Claude odrzucił wstępnie,
z powodem przy każdym programie: przywróć, co odrzucił za szybko, resztę potwierdź.

**Dodaj program.** Wystarczy nazwa. Podczas pisania widać podobne programy, które już są na liście, a kliknięcie otwiera
kartę. Drugi raz ten sam program doda się dopiero po naciśnięciu „Dodaj mimo to". Zaraz po dodaniu można go wycofać
przyciskiem „Cofnij".

**Klawiatura.** Litera na przycisku robi to samo co kliknięcie: na przykład T, potem B. Esc cofa zaczętą odpowiedź, ukośnik
„/" szuka z każdego ekranu, strzałki chodzą po kolejce. Całą listę pokazuje znak zapytania albo „Skróty klawiszowe"
w menu konta; tam też można je wyłączyć.

Adres w przeglądarce prowadzi zawsze do otwartego programu, więc link do karty można wysłać drugiej osobie. Gdy ktoś
zmieni program w chwili, gdy go oceniasz, aplikacja niczego nie nadpisze i pokaże aktualny stan. Każdy błąd zapisu
zostaje na ekranie, dopóki go nie zamkniesz, i mówi wprost, czy coś się zapisało. Gdy zabrakło połączenia, wystarczy
„Spróbuj ponownie".

## Co znaczą stany

| na ekranie | co oznacza |
|---|---|
| Do oceny | czeka na decyzję; wraca tu też program obserwowany, gdy ruszy nabór albo pojawi się nowy termin |
| Twoja zgoda | ktoś z zespołu proponuje wziąć, czeka na Ciebie |
| Pytania | ktoś zadał pytanie; gdy Claude odpowie, program wraca do oceny |
| W toku | bierzemy: wniosek w przygotowaniu albo złożony |
| Zakończone | wynik znany; przy nowej edycji można ocenić ponownie |
| Obserwujemy | ciekawe, ale nie teraz |
| Odpuszczone | pasuje, ale szkoda czasu; nie wraca |
| Nie dla nas | odrzucone przez zespół, z powodem; nie wraca |
| Odrzucone przez Claude | wstępnie odrzucone przy wczytywaniu; można przywrócić |
| Minął | nikt nie zdecydował przed terminem |

Własną decyzję cofa przycisk „Cofnij" w komunikacie. W Decyzjach widać go pod kolejką do następnej decyzji, najwyżej
14 minut, na innych ekranach na dole przez 10 sekund, a nad otwartą kartą w jej górnym pasku. Tak samo cofniesz zmianę osoby,
która prowadzi, i dodanie programu. Później służy do tego „Zmień decyzję" na karcie programu. Przy programach w toku
i zakończonych ten przycisk masz tylko Ty.

## Zasady, o których warto wiedzieć

- **Prawdziwe dokumenty grantowe nie trafiają do repozytorium.** Żadnych treści wniosków, budżetów, nazwisk,
  e-maili, telefonów, NIP-ów ani korespondencji. Repozytorium przechowuje kod i dokumentację; dane leżą w bazie.
- **Nic nie zmienia się na produkcji bez Twojej zgody.** Claude nie wypycha zmian do bazy w chmurze i nie wdraża
  niczego, dopóki wyraźnie o to nie poprosisz.
  Jedyny stały wyjątek zacznie działać razem z automatyzacją: Claude sam wczyta fakty o programach i odpowiedzi na pytania.
- **Usunąć można tylko to, co ktoś dopisał ręcznie.** Naboru z importu nie da się skasować — następny import i
  tak by go przywrócił. Zamiast tego wybierz „Nie dla nas" albo „Odpuszczamy". Program, o którym ktoś już zdecydował,
  możesz usunąć tylko Ty. Na ekranach wycofasz program tylko zaraz po dodaniu; później poproś o to Claude'a.
- **Wczytanie nowych danych nigdy nie zmienia decyzji ani opinii.** Jeśli miałoby usunąć program albo zmienić termin
  lub ocenę ponad 20% programów, zatrzymuje się i nic nie zapisuje, dopóki się nie zgodzisz.
- **Projekt Supabase na darmowym planie zasypia** po tygodniu bez ruchu i wtedy nie da się zalogować. Dane zostają.
  Wejdź na stronę projektu w Supabase i kliknij *Restore project* albo poproś o to Claude'a.

## Nowa osoba

1. W Supabase wejdź w *Authentication → Users → Add user*, wpisz adres i hasło (co najmniej 12 znaków) i zaznacz
   *Auto confirm user*. Hasło przekaż tej osobie osobiście.
2. Napisz do Claude'a, kto to jest i które projekty ma widzieć: Keep It Healthy, Senior czy oba. Claude wpisze to konto na
   listę osób. Bez tego wpisu samo konto nic nie pokazuje.

Gdy ktoś odchodzi, najpierw napisz do Claude'a, żeby zabrał dostęp. Potem usuń konto tam, gdzie je dodajesz.
Decyzje i opinie tej osoby zostają.

Gdy ktoś zapomni hasła, usuń jego konto i dodaj je od nowa z tym samym adresem i nowym hasłem. Dostęp i decyzje zostają.

## Kopia zapasowa

Darmowy Supabase nie robi kopii. Kopia aplikacji obejmuje to, co wpisali ludzie: decyzje, opinie, notatki, programy
dodane ręcznie i listę osób z dostępem. Same fakty o programach odtwarza ostatnia baza badawcza. Kopię i odtworzenie
robi Claude na Twoją prośbę; codzienne kopie dojdą razem z automatyzacją. Odtworzenie sprawdziliśmy na prawdziwych
danych: lista, historia i opinie wróciły bez różnic.
