# Instrukcja dla właściciela — Grants

**Stan: działa lokalnie, nie jest jeszcze nigdzie wdrożone.** Baza, import z dashboardu i aplikacja działają na
komputerze deweloperskim. Nie ma jeszcze projektu w chmurze ani adresu, pod który można wejść z przeglądarki.

## Czym to jest

Kolejka decyzji grantowych Keep It Healthy — następca dashboardu „Programy finansowania 2027". Te same nabory,
te same statusy i etapy, ale w bazie danych: kilka osób może pracować naraz, nic się nie nadpisuje, a historia
zmian statusu zostaje.

Dwie przestrzenie pracy, Keep It Healthy i Senior, dzielą jedną listę naborów. Fakty o naborze (termin, kto
ogłasza, kwota) są wpisane raz; każda przestrzeń ma własną ocenę i własny status.

## Co jest gotowe

- Pełny schemat bazy z osiemioma tabelami i historią zmian statusu.
- Import z dashboardu: 972 pozycje, 597 naborów, 40 zasobów. Można go puszczać wielokrotnie — nigdy nie nadpisze
  tego, co ktoś wpisał ręcznie.
- Siedem funkcji, przez które aplikacja rozmawia z bazą. Nic poza nimi nie jest dostępne z przeglądarki.
- Aplikacja: lista naborów pogrupowana po miesiącu zamknięcia, filtry, wyszukiwarka, zmiana statusu, priorytetu,
  osoby, etapów i notatki prosto na liście, zakładka z zasobami.
- Komplet testów: 53 testy bazy, 18 testów logiki widoku, 4 testy przeklikujące aplikację od logowania po zapis.

## Czego jeszcze nie ma

- Projektu w chmurze i adresu do wejścia — to następny krok.
- Kont dla osób z zespołu. Rejestracji nie ma z założenia: konto zakłada się, dopisując adres e-mail do listy.
- Przypomnień o terminach. Aplikacja pokazuje, co się zbliża, ale nikogo o tym nie powiadamia.

## Jak dodać osobę

Konta nie powstają same — to świadoma decyzja. Dopisanie adresu do listy uprawnionych sprawia, że ta osoba może
się zalogować; bez tego zobaczy tylko komunikat o braku dostępu. Role są dwie: `owner` i `member`.

Kiedy powstanie projekt w chmurze, dopisanie osoby będzie jednym poleceniem — poproś o nie Claude'a i podaj
adres oraz rolę.

## Co znaczą statusy

| status | co oznacza |
|---|---|
| do decyzji | trzeba zdecydować, czy startujemy |
| w przygotowaniu | piszemy wniosek |
| złożone | wniosek poszedł, czekamy |
| przyznane | mamy to |
| odrzucone | nie dostaliśmy |
| obserwuję | ciekawe, ale nie teraz |
| do wyjaśnienia | brakuje informacji, żeby ocenić |
| odpuszczone | świadomie nie startujemy |

Zadania mają tylko „otwarte" i „zrobione".

## Zasady, o których warto wiedzieć

- **Prawdziwe dokumenty grantowe nie trafiają do repozytorium.** Żadnych treści wniosków, budżetów, nazwisk,
  e-maili, telefonów, NIP-ów ani korespondencji. Repozytorium przechowuje kod i dokumentację; dane leżą w bazie.
- **Nic nie zmienia się na produkcji bez Twojej zgody.** Claude nie wypycha zmian do bazy w chmurze i nie wdraża
  niczego, dopóki wyraźnie o to nie poprosisz.
- **Usunąć można tylko to, co ktoś dopisał ręcznie.** Naboru z importu nie da się skasować — następny import i
  tak by go przywrócił. Zamiast tego ustaw mu status „odpuszczone"; lista domyślnie takie ukrywa.
- **Projekt Supabase na darmowym planie zasypia** po tygodniu bez ruchu. Przed wdrożeniem trzeba to rozwiązać
  (RPWZL-CRM robi to zaplanowanym zapytaniem co kilka dni).

## Kopia zapasowa

Do opisania, kiedy powstanie projekt w chmurze. Dziś wszystkie dane są odtwarzalne z importu.
