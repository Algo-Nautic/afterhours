'use strict';
// drive-lines.js: the words of Drive. All lines are written for this app, except QUOTES, which are short, out of copyright and name
// their source. House rules: talk to one person, never shame, never promise, nothing about health.
(function (G) {
 const t = s => s.trim().split('\n').map(x => x.trim()).filter(Boolean);
 const MOODS = [
  { id: 'start', name: 'Get me started', lines: t(`
Two minutes. That is the whole deal. Begin.
You do not need the mood. You need the first move.
Open the thing. That counts as starting.
The first step is allowed to be ugly.
Nobody sees the start. Everybody sees what it became.
Ready is a feeling. Started is a fact.
Make it small enough that you cannot say no.
Press play. Stand up. Go.
The blank page is not judging you. It is waiting for you.
Start where your feet are.
Begin badly. Fix it in motion.
One song. One task. Nothing else exists.
Today does not need a plan. It needs a push.
Momentum is made, not found.
You have begun harder things than this.
Put your shoes on. Let the rest argue later.
The door is heavier in your head.
Do the first line. The second one knows the way.
Small start. Real start.
It gets lighter the moment you lift it.
Trade the perfect hour for this one.
The only wrong first step is the one you keep rehearsing.
Five, four, three, moving.
You are one song away from being in it.
Begin before the doubt finds its shoes.
This is the part where it starts.`) },
  { id: 'push', name: 'Push me', lines: t(`
One more. Then we talk.
You are stronger than the last thing you finished.
This is the rep that the others were for.
Louder than the doubt.
Heavy is just a word for worth it.
Breathe in. Stand taller. Again.
The middle is where it gets made.
Strong is built in the minutes nobody claps for.
Keep the promise you made when it was easy.
Turn it up. Then turn up.
You came here on purpose.
Leave a little of today on the floor.
Hard is not a stop sign.
Show this song who it is playing for.
Steady hands. Loud heart.
You have a gear you have not used yet.
This chorus is yours. Take it.
Effort is the one thing nobody can do for you, or take from you.
Be the loudest quiet person in the room.
Not faster than them. Further than yesterday.
Let the drums carry the part you cannot.
Everything you lift, lifts you back.
Hold the line until the last beat.
Somewhere in this song is your second wind.
You are not tired of this. You are in the middle of it.
Finish the set. Keep the story.`) },
  { id: 'focus', name: 'Lock me in', lines: t(`
One thing. All of you.
The world can wait one album.
Close the tabs. Keep the song.
Depth beats speed today.
Give it your whole attention and watch it get smaller.
Quiet is a tool. Use it.
Do less at once. Do more by the end.
This hour has one name on it.
The next right line. Then the next.
Nothing on that phone is more interesting than what you are making.
Slow is smooth. Smooth gets there.
Attention is the rarest thing you own. Spend it here.
You are allowed to be unavailable.
Stay with it past the itch to leave.
Let it be boring. Boring is where the work is.
One window. One song. One problem.
The noise is optional.
Build it like someone will read it in ten years.
Go deep enough to forget the clock.
Every distraction is a door. Leave them shut for now.
Think on paper. Then think again.
You do not have to do it all. You have to do this.
The details are the work.
Headphones on. World off.
Patience is focus with a longer song.`) },
  { id: 'back', name: 'Bring me back', lines: t(`
You are not behind. You are here.
Bad day. Good person. Both can be true.
You have come back before. You know the road.
Rest counts. So does returning.
Today can begin at any hour.
That was a chapter, not the title.
Missing once is just a day.
You are allowed to start again without an apology.
What you built is still there. Go and look.
Fall in any direction. Get up in yours.
The comeback does not need an audience.
You kept more than you lost.
Be as kind to yourself as you would be to a friend who tried.
Nobody climbs in a straight line.
One bad page. Keep the book.
The you that started this is still on your side.
It is fine to go slowly. It is still going.
Pick up the nearest piece.
You are not starting over. You are starting with more.
Let today be enough, and let it be a start.
The song still knows you.
Some days the win is that you opened the curtains.
Whatever yesterday was, it is finished.
Return softly. Return anyway.
There is no late here.`) },
  { id: 'steady', name: 'Steady me', lines: t(`
One breath. Then one thing.
You can be unsure and still be fine.
Nothing has to be solved in this song.
Feet on the floor. Sound in the room. You are here.
Let the thought pass like traffic.
You do not have to win the day. You can just be in it.
Slow down. Nothing good is leaving without you.
Soft is not weak.
It is allowed to be quiet in here.
You can carry this and still put it down for a minute.
Not every question needs an answer tonight.
This feeling is weather. You are the place it passes through.
Loosen your jaw. Drop your shoulders. Stay.
You are doing better than it feels.
Let the music hold the next four minutes.
Enough is a real amount.
Someone is glad that you exist today.
Let good enough be good.
Go gently. You will still arrive.
The night is long enough for both of you.
You do not owe anyone a storm-free face.
Be where the song is.
The day can be small and still be yours.
Leave it unfinished. It will keep.`) },
  { id: 'finish', name: 'Help me finish', lines: t(`
The last ten percent is where your name goes.
Close it. Ship it. Breathe.
Done has a sound. Go and hear it.
You did not come this far to save it as a draft.
Finish the small thing. Feel the big one move.
Land it.
Tie the knot, cut the thread.
One clean ending beats five bright beginnings.
You are closer than it looks from in here.
Finish tired. Finish proud.
Give the ending what you gave the start.
It does not have to be perfect to be finished.
Last mile, same legs.
Send it before you talk yourself out of it.
Future you is already saying thank you.
Let the last song find you done.
Put the full stop where it belongs.
Almost is a place to leave.
Cross it off with a heavy hand.
The finish line does not care how you look.
One more push, then it is a story.
Somebody is waiting for the thing only you are making.
End it well. Then end the day.
Walk the last stretch. Walking counts.`) },
  { id: 'win', name: 'Celebrate', lines: t(`
You did that. Sit in it for one whole song.
Play it loud. You earned the volume.
Look back for a second. See?
Remember this feeling. You made it.
Take the lap.
That was not luck. You were there. I saw.
Tell someone. It is not bragging if it is joy.
Write it down before you call it normal.
Once, this was only a wish.
Dance badly. Nobody is marking it.
Small win. Real confetti.
The person who doubted this was you. Say hello.
Today goes on the good shelf.
Let it be good without a but.
You kept going and it turned into this.
Save some of this for a Tuesday.
Champions also eat snacks. Go.
Proud looks good on you.
You made the hard thing look like a song.
Frame it, even if only in your head.
Next can wait until the chorus ends.
This is what all that practice sounds like.`) },
  { id: 'desi', name: 'Desi mode', lines: t(`
Chal, shuru karte hain.
Dar ko bol, baad mein aana.
Aaj ka kaam, aaj ka naam.
Ek gaana, ek kaam. Bas.
Thoda aur. Phir chai.
Dheere chal, par chal.
Haar nahi, bas interval hai.
Mehnat ka apna beat hota hai.
Tu kar lega. Pehle bhi kiya hai.
Ruk mat. Abhi toh drop baaki hai.
Khud pe bharosa, volume full.
Aaj nahi hua? Kal phir aayenge.
Apna time abhi chal raha hai.
Sapne bade, kadam chhote, roz.
Jo shuru kiya hai, usko ending de.
Shor bahar, sukoon andar.
Local train pakad li, toh yeh bhi pakad lenge.
Baarish ho ya traffic, hum pahunchte hain.
Dil se kar. Dimaag saath aa jayega.
Thak gaya? Baith. Saans le. Phir chal.
Jeet chhoti ho ya badi, mithai toh banti hai.
Gir ke uthna bhi practice hai.`) },
 ];
 const q = (mood, text, by) => ({ mood, text, by });
 const QUOTES = [
  q('back', 'I am the master of my fate: I am the captain of my soul.', 'W. E. Henley, “Invictus”'),
  q('push', 'To strive, to seek, to find, and not to yield.', 'Tennyson, “Ulysses”'),
  q('start', 'Our doubts are traitors, and make us lose the good we oft might win, by fearing to attempt.', 'Shakespeare, “Measure for Measure”'),
  q('finish', 'The best way out is always through.', 'Robert Frost, “A Servant to Servants”'),
  q('start', 'Act, — act in the living Present!', 'Longfellow, “A Psalm of Life”'),
  q('push', 'Nothing great was ever achieved without enthusiasm.', 'Emerson, “Circles”'),
  q('steady', 'I am large, I contain multitudes.', 'Walt Whitman, “Song of Myself”'),
  q('back', 'If hopes were dupes, fears may be liars.', 'A. H. Clough, “Say not the Struggle nought Availeth”'),
  q('push', 'Ah, but a man’s reach should exceed his grasp, or what’s a heaven for?', 'Robert Browning, “Andrea del Sarto”'),
  q('desi', 'Where the mind is without fear and the head is held high.', 'Rabindranath Tagore, “Gitanjali”'),
  q('focus', 'Let right deeds be thy motive, not the fruit which comes from them.', 'Bhagavad Gita, tr. Edwin Arnold'),
  q('steady', 'Hope is the thing with feathers that perches in the soul.', 'Emily Dickinson'),
 ];
 const LINES = [...MOODS.flatMap(m => m.lines.map(text => ({ mood: m.id, text, by: '' }))), ...QUOTES];
 const api = { MOODS: MOODS.map(({ id, name }) => ({ id, name })), LINES };
 if (typeof module !== 'undefined' && module.exports) module.exports = api;
 if (typeof window !== 'undefined') G.AfterhoursDriveLines = Object.freeze(api);
})(typeof window === 'undefined' ? globalThis : window);
