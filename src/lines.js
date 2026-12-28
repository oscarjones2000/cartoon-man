/* LINES — everything the Professor and the Dummy say. P = Professor, D = Dummy. Change the jokes here.
   Explanations are only used when the thing they explain has really just happened. */
(function (CM) {
  'use strict';
  const P = text => ({ who: 'P', text }), D = text => ({ who: 'D', text });
  CM.Lines = {
    welcome: [[P('Ah. A visitor. I am the Professor. This is Dummy. He knows absolutely nothing, so you two should get along.'), D('Charming.'),
      P('There are fifty of him, all slightly different. They must learn to walk to that flag. Nobody will tell them how. Least of all me.'),
      P('The orange cable is a safety harness. It holds him up at first, and lets go as he improves. Now then. How many will reach the flag?')]],
    back: [[P('You came back. Voluntarily. How unusual.'), D('He practised his surprised face for that.'), P('How many will reach the flag this time?')]],
    ask: [[P('Right. Fifty dummies, one flag. How many will make it?')], [P('Your prediction, please. Scientists call it a hypothesis. It means a guess in a lab coat.')], [P('How many this time? Do take your time. I have only been here since Tuesday.')],
      [D('Please guess a high number. For morale.'), P('Guess honestly. Morale is not my department.')], [P('Another round. How many will reach the flag? Look at the last score. It is called evidence, and it is free.')]],
    go: [[D('Here we go. Again.')], [D('I have a good feeling about this. I have been wrong before.')], [D('Left leg, then the other one. How hard can it be?')], [D('Tell my mother I was brave. I do not have a mother. Tell the toaster.')], [D('Has anyone checked the floor? It keeps hitting me.')]],
    none: [[D('Floor. We meet again.'), P('Zero. A perfect score, if one is collecting zeros.')], [P('Not one. Still, a very tidy row of failures.'), D('Thank you. We rehearsed.')], [P('Nobody reached the flag. The flag is thrilled. It likes the quiet.')]],
    few: [[P('A few of them made it. I am almost moved. Almost.'), D('I did it! Which leg was that?')], [P('Some reached the flag. The rest have chosen a career lying down.')], [D('We are improving.'), P('Let us not start a parade.')]],
    many: [[P('That is most of them. I had prepared a speech about failure. What a waste.'), D('Read it anyway. We like the voice.')], [D('Look at us. Walking. Like people who have somewhere to be.')], [P('Good heavens. Competence. In my laboratory.')]],
    star: { 1: [[P('One star. I would frame it, but there is no budget for frames.')]], 2: [[P('Two stars. Do try to look surprised. I am.')]],
      3: [[P('Three stars. Forty or more, with no harness. That is really very good. Do not tell anyone I said so.'), D('He is crying.'), P('It is the dust.')]] },
    harness: [[P('Enough of them for three stars, but the cable is still helping. The third star is for walking without it. I do not make the rules. Actually, I do.')]],
    exact: [[P('Your guess was exactly right. I shall be checking the room for cameras.')], [P('Exactly right. Either you are a genius, or a very lucky potato.')]],
    close: [[P('Your guess was very close. Irritatingly so.')], [P('Close. You looked at the evidence, didn\'t you? Nobody ever does that.')]],
    high: [[P('You guessed too high. Optimism. We had some of that here once.')], [P('Fewer than you thought. Wrong guesses are how science works. We are doing an enormous amount of science.')]],
    low: [[P('More than you thought. He would be hurt, if he had feelings.'), D('I have one. It is hurt.')], [P('You guessed too low. Never underestimate a dummy. I did, and now I have fifty.')]],
    // Did the last piece of advice work? both: he did it more AND more reached the flag. habit: he did it more, but no more reached the flag. no: he did not do it more
    effect: {
      both: [[P('He took your advice, and more of them got there. It may even have been because of you. Hard to be sure from one try.')], [P('More of what you asked for, and more at the flag. Promising. Do it twice and I might believe it.')]],
      habit: [[P('He did exactly what you asked. It did not help. That is useful to know, and mildly funny.')], [P('Advice taken, no more of them arrived. Perhaps something else is the problem. Look at how they fall.')]],
      no: [[P('He has not really taken your advice yet. He is thinking about it. Slowly.')], [P('Your advice has gone in one ear. He does not have ears. Give it another round.')]],
    },
    // What went wrong for most of those who missed the flag
    why: {
      backwards: [[P('Most of the others leaned back too far and toppled over. Your feet need to stay under your middle. His had other plans.')]],
      forwards: [[P('Most of the others tipped forwards. The top half set off without telling the legs.')]],
      buckled: [[P('Most of the others folded at the knees. Legs only hold you up if you keep pushing down. A detail he overlooked.')]],
      stuck: [[P('Most of the others simply stopped. No step forward for a while, and the turn is over. I have had meetings like that.')]],
      finished: [[P('Most of the others ran out of time. Upright, dignified and nowhere near the flag.')]],
    },
    coach: [[P('You may change one thing. Only one. Change everything at once and you will never know what worked.')], [P('Pick one bit of advice. He gets points for following it, and points are all he lives for.')], [P('One change, if you like. Or leave him be. Doing nothing is a perfectly good experiment, and very restful.')]],
    learn: [[P('Here is the clever bit. The best ones are mixed together to make the next fifty. The rest are thanked for their time.')], [P('Every new dummy is copied from the good ones, with small mistakes added on purpose. Now and then, a mistake is an improvement. That is how you got here too.')],
      [P('Nobody shows him how to walk. He tries, he falls, and whatever scored best is kept. Lots of real computers learn like this, with less falling.')], [D('Is this the bit where I practise?'), P('This is the bit where you fall over where nobody can see.'), D('Kind of you.')], [P('More practice. It will not always go up. Learning wobbles, much like him.')]],
    chosen: { speed: [[D('Faster. Towards the thing I fall over near. Understood.')]], knees: [[D('Knees up. How festive.')]], upright: [[D('Stand up tall. Further to fall, but lovely posture.')]], none: [[D('No advice at all. How refreshing.')]] },
    opens: [[P('The next level is open. It is harder, naturally. I designed it on a Monday.'), D('I was hoping for a rest.')], [P('Another level is open. You may go there, or stay here where it is safe and boring.')]],
    level: [
      [P('Back to the flag. Nothing in the way, and still they manage to trip.')],
      [P('Level two. I have put a box in the way. It is twenty centimetres tall, about a stair, and has done nothing wrong.'), D('It is looking at me.'), P('He still remembers how to walk. He has simply never met furniture. How many will get over it and reach the flag?')],
      [P('Level three. Two boxes. The second is taller, because I had a spare.'), D('You could have kept it.'), P('How many will get past both?')],
    ],
    end: [[P('That is every level I have. You have finished my life\'s work in an afternoon. I am not upset.'), D('He is a bit upset.')]],
  };
})(globalThis.CM);
