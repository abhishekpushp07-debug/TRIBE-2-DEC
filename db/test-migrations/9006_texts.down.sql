drop trigger declare_texts on app.channels;
drop trigger declare_texts on app.episodes;
drop trigger declare_texts on app.dramas;
drop policy word_state_declared on app.word_state;
drop policy text_checks_declared on app.text_checks;
drop function app.declare_texts();
