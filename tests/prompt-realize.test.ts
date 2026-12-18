import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  article,
  clause,
  conjoin,
  coordinated,
  counted,
  gerund,
  participle,
  past,
  plural,
  relative,
  sentence,
  thirdPerson,
  verbForms,
} from '../src/shared/prompt/realize.ts';

// The realizer's contract: English morphology and agreement over any words the
// caller supplies. These cases pin the regular rules and the irregular forms
// the site's vocabulary needs.

test('plural follows the regular rules and the irregular list', () => {
  assert.equal(plural('turn'), 'turns');
  assert.equal(plural('match'), 'matches');
  assert.equal(plural('class'), 'classes');
  assert.equal(plural('story'), 'stories');
  assert.equal(plural('day'), 'days');
  assert.equal(plural('photo'), 'photos');
  assert.equal(plural('person'), 'people');
  assert.equal(plural('analysis'), 'analyses');
  assert.equal(plural('sheep'), 'sheep');
  assert.equal(plural('information'), 'information');
  assert.equal(plural('Person'), 'People');
});

test('counted keeps the singular for one', () => {
  assert.equal(counted(0, 'turn'), '0 turns');
  assert.equal(counted(1, 'turn'), '1 turn');
  assert.equal(counted(2, 'match'), '2 matches');
});

test('third person singular inflects like English', () => {
  assert.equal(thirdPerson('run'), 'runs');
  assert.equal(thirdPerson('watch'), 'watches');
  assert.equal(thirdPerson('carry'), 'carries');
  assert.equal(thirdPerson('have'), 'has');
  assert.equal(thirdPerson('do'), 'does');
  assert.equal(thirdPerson('be'), 'is');
  assert.equal(thirdPerson('go'), 'goes');
});

test('past tense: regular, doubled, y-to-ied, and irregular', () => {
  assert.equal(past('generate'), 'generated');
  assert.equal(past('stop'), 'stopped');
  assert.equal(past('plan'), 'planned');
  assert.equal(past('carry'), 'carried');
  assert.equal(past('open'), 'opened');
  assert.equal(past('run'), 'ran');
  assert.equal(past('write'), 'wrote');
  assert.equal(past('build'), 'built');
  assert.equal(past('be'), 'was');
});

test('participle and gerund', () => {
  assert.equal(participle('run'), 'run');
  assert.equal(participle('write'), 'written');
  assert.equal(participle('generate'), 'generated');
  assert.equal(gerund('run'), 'running');
  assert.equal(gerund('make'), 'making');
  assert.equal(gerund('see'), 'seeing');
  assert.equal(gerund('generate'), 'generating');
  assert.equal(gerund('be'), 'being');
});

test('final y, w, and x are not doubled', () => {
  assert.equal(past('play'), 'played');
  assert.equal(past('snow'), 'snowed');
  assert.equal(past('box'), 'boxed');
  assert.equal(participle('play'), 'played');
  assert.equal(participle('snow'), 'snowed');
  assert.equal(participle('box'), 'boxed');
  assert.equal(gerund('play'), 'playing');
  assert.equal(gerund('snow'), 'snowing');
  assert.equal(gerund('box'), 'boxing');
});

test('verbForms lists every surface form of a verb', () => {
  assert.deepEqual(verbForms('sleep').sort(), ['sleep', 'sleeping', 'sleeps', 'slept'].sort());
  assert.ok(verbForms('eat').includes('ate'));
  assert.ok(verbForms('eat').includes('eaten'));
  assert.ok(verbForms('eat').includes('eating'));
  assert.ok(verbForms('be').includes('is'));
});

test('a/an follows the sound, not just the letter', () => {
  assert.equal(article('script'), 'a');
  assert.equal(article('agent'), 'an');
  assert.equal(article('hour'), 'an');
  assert.equal(article('user'), 'a');
  assert.equal(article('FAQ'), 'an');
  assert.equal(article('URL'), 'a');
});

test('agreement: first, second, third singular and plural', () => {
  assert.equal(clause({ subject: 'I', verb: 'run' }), 'I run');
  assert.equal(clause({ subject: 'you', verb: 'run' }), 'you run');
  assert.equal(clause({ subject: 'it', verb: 'run' }), 'it runs');
  assert.equal(clause({ subject: 'they', verb: 'run' }), 'they run');
  assert.equal(clause({ subject: 'the turn', verb: 'run' }), 'the turn runs');
  assert.equal(clause({ subject: 'the turns', verb: 'run' }), 'the turns run');
  assert.equal(clause({ subject: 'two projects', verb: 'be' }), 'two projects are');
  // The heuristic can be overridden when the words do not say the number.
  assert.equal(clause({ subject: 'the news', verb: 'run' }), 'the news runs');
  assert.equal(clause({ subject: 'the team', verb: 'run', number: 'plural' }), 'the team run');
});

test('the verb be agrees and negates without do-support', () => {
  assert.equal(clause({ subject: 'I', verb: 'be', object: 'a script' }), 'I am a script');
  assert.equal(clause({ subject: 'it', verb: 'be', object: 'a model' }), 'it is a model');
  assert.equal(clause({ subject: 'they', verb: 'be', object: 'here' }), 'they are here');
  assert.equal(clause({ subject: 'I', verb: 'be', negated: true, object: 'a person' }), 'I am not a person');
  assert.equal(clause({ subject: 'it', verb: 'be', negated: true }), 'it is not');
  assert.equal(clause({ subject: 'I', verb: 'be', tense: 'past' }), 'I was');
  assert.equal(clause({ subject: 'they', verb: 'be', tense: 'past' }), 'they were');
});

test('negation uses the right auxiliary and keeps the verb base', () => {
  assert.equal(clause({ subject: 'I', verb: 'sleep', negated: true }), 'I do not sleep');
  assert.equal(clause({ subject: 'it', verb: 'run', negated: true }), 'it does not run');
  assert.equal(clause({ subject: 'I', verb: 'have', negated: true, object: 'a body' }), 'I do not have a body');
  assert.equal(clause({ subject: 'I', verb: 'learn', negated: true, tense: 'past' }), 'I did not learn');
});

test('a sentence is capitalised and finished, unless told otherwise', () => {
  assert.equal(sentence({ subject: 'I', verb: 'sleep', negated: true }), 'I do not sleep.');
  assert.equal(
    sentence({ subject: 'goal-loop', verb: 'generate', object: 'a workspace' }, { capitalize: false }),
    'goal-loop generates a workspace.',
  );
});

test('conjoin reads like a list', () => {
  assert.equal(conjoin(['goal-loop']), 'goal-loop');
  assert.equal(conjoin(['goal-loop', 'Model Lab']), 'goal-loop and Model Lab');
  assert.equal(conjoin(['goal-loop', 'Model Lab', 'This site'], 'or'), 'goal-loop, Model Lab, or This site');
});

test('coordinated verbs share one subject and auxiliary', () => {
  assert.equal(
    coordinated([
      { subject: 'I', verb: 'sleep', negated: true },
      { subject: 'I', verb: 'eat', negated: true },
      { subject: 'I', verb: 'dream', negated: true },
    ]),
    'I do not sleep, eat, or dream',
  );
  assert.equal(
    coordinated([
      { subject: 'it', verb: 'run' },
      { subject: 'it', verb: 'sleep' },
      { subject: 'it', verb: 'eat' },
    ]),
    'it runs, sleeps, and eats',
  );
  assert.equal(
    coordinated([
      { subject: 'I', verb: 'run' },
      { subject: 'you', verb: 'walk' },
    ]),
    'I run, and you walk',
  );
});

test('relative clauses attach to a noun phrase', () => {
  assert.equal(relative('a script', { verb: 'run', object: 'in your browser' }), 'a script that runs in your browser');
  assert.equal(relative('Pau Kim', { verb: 'build', object: 'workspaces' }, 'who'), 'Pau Kim who builds workspaces');
});

test('relative clauses preserve the antecedent number', () => {
  assert.equal(relative('three projects', { verb: 'run' }), 'three projects that run');
  assert.equal(relative('two scripts', { verb: 'be' }, 'which'), 'two scripts which are');
});
