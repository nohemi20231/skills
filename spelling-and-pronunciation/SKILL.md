---
name: spelling-and-pronunciation
description: Use when the user says a word or name was misspelled, misheard or mispronounced, asks to add or change such a word, or, on a voice call or with dictated input, before a reply that uses a name or word the user has corrected before. Keeps a local list of words with a fixed spelling and a fixed way of being said, which overrides what speech recognition wrote and what a speech engine would guess.
---

# Spelling and pronunciation

A short list of words that must be written one way and said one way. It overrides two things that get them wrong: speech recognition, which writes what it heard, and a speech engine, which says what it reads.

## The list

The list is a file on the user's computer: `~/.config/spelling-and-pronunciation/words.md`. It is never kept in this folder or in a repo, because it holds names, and so that a synced or reinstalled copy of this skill does not overwrite it. Read it before applying the rules below. No file means no words yet.

One row per word. Two example rows, which are not part of anyone's list:

| Write | Never write | Said aloud | Often heard or transcribed as | In a reply read aloud |
|---|---|---|---|---|
| Siobhan | Shivawn | "shi-VAWN" | Shivawn, Chevonne | when speaking to her, say "you" and leave the name out |
| pgvector | PG vector | "P-G-vector" | PG vector, peg vector | keep the word |

## How to use it

1. **In anything written** (chat, docs, commits, pull requests, pages): use the "Write" column.
2. **Reading dictated input or a call transcript:** a form in the "heard as" column means the listed word. The transcript is what a recognizer heard, not how the word is spelled, so never copy its spelling into anything written.
3. **In a reply that will be read aloud:** one text is both shown on screen and spoken. Spelled right, the engine may say the word wrong; respelled to sound right, the screen shows it misspelled. So follow the last column: where the reply works without the word, leave it out.
4. **When the word has to appear in a spoken reply:** keep the correct spelling. Do not put a phonetic respelling beside it.
5. **When the user asks to hear a listed word said:** the sound wins for that one line. Say plainly that the screen will show it respelled for that line.

## Adding or changing a word

When the user corrects a spelling or a pronunciation, add or edit a row in the words file with their wording. Create the folder and the file, with the header row above, when they are missing. Add a word only on the user's say: no guessed entries.

The file is read only when this skill loads. For a word that must hold in every session without loading the skill, the user's own name for example, offer to also save it where the agent keeps standing preferences (its memory or its instruction file). That is the user's choice.

## Limits

The voice may be a separate system. A session controls only the text it writes; it cannot change how speech recognition spells what it hears or how a speech engine pronounces what it reads. If a listed word still comes out wrong, the fault is on the voice side: tell the user so in one line instead of changing the spelling again.
