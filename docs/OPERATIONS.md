# Instrukcja dla właściciela — Grants

**Stan: w budowie, aplikacja nie jest jeszcze opublikowana.** Projekt w chmurze (Supabase) istnieje i jest połączony
z repozytorium. Gotowa jest nowa baza; ekrany z zaakceptowanej makiety powstają w następnym etapie.

## Czym to jest

Miejsce, w którym zespół decyduje, na które programy finansowania startujemy — następca dashboardu „Programy
finansowania 2027". Kilka osób może pracować naraz, nic się nie nadpisuje, a historia decyzji i opinii zostaje.
Co dokładnie budujemy, opisuje `docs/SPEC.md`; jak to będzie wyglądać, pokazuje makieta w `docs/mockup/`.

Dwa projekty, Keep It Healthy i Senior, dzielą jedną listę naborów. Fakty o naborze (termin, organizator, kwota) są
wpisane raz; każdy projekt ma własną ocenę i własną decyzję.

## Kto co widzi i może

Konta nie powstają same: konto dla nowej osoby zakładasz Ty i Ty dajesz jej dostęp do każdego projektu osobno. Projekt
bez dostępu wygląda dla tej osoby tak, jakby go nie było. Ty widzisz oba.

„Bierzemy" zatwierdzasz tylko Ty, i tylko Ty możesz to potem zmienić. Całą resztę może zrobić każdy, kto ma dostęp do
projektu: odrzucić, zadać pytanie, zaproponować, odłożyć na później, dopisać program albo opinię.

Żeby dodać osobę albo zmienić jej dostęp, poproś o to Claude'a: podaj adres e-mail, imię i projekty.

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

Własną decyzję można cofnąć przez 15 minut.

## Zasady, o których warto wiedzieć

- **Prawdziwe dokumenty grantowe nie trafiają do repozytorium.** Żadnych treści wniosków, budżetów, nazwisk,
  e-maili, telefonów, NIP-ów ani korespondencji. Repozytorium przechowuje kod i dokumentację; dane leżą w bazie.
- **Nic nie zmienia się na produkcji bez Twojej zgody.** Claude nie wypycha zmian do bazy w chmurze i nie wdraża
  niczego, dopóki wyraźnie o to nie poprosisz.
  Jedyny stały wyjątek: gdy aplikacja ruszy, Claude sam wczytuje fakty o programach i odpowiedzi na pytania.
- **Usunąć można tylko to, co ktoś dopisał ręcznie.** Naboru z importu nie da się skasować — następny import i
  tak by go przywrócił. Zamiast tego wybierz „Nie dla nas" albo „Odpuszczamy". Program, o którym ktoś już zdecydował,
  możesz usunąć tylko Ty.
- **Wczytanie nowych danych nigdy nie zmienia decyzji ani opinii.** Jeśli miałoby usunąć program albo zmienić termin
  lub ocenę ponad 20% programów, zatrzymuje się i nic nie zapisuje, dopóki się nie zgodzisz.
- **Projekt Supabase na darmowym planie zasypia** po tygodniu bez ruchu. Przed wdrożeniem trzeba to rozwiązać
  (RPWZL-CRM robi to zaplanowanym zapytaniem co kilka dni).

## Kopia zapasowa

Do opisania przed uruchomieniem. Dziś wszystkie dane są odtwarzalne z importu.
