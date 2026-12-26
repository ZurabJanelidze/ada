'use strict';

// The conversation cards are independent of the editor and the user's documents.
// Each line supplies a prompt, alternate phrasings and a choice of follow-ups.
(globalThis.AdaSources ||= {}).casual = function* () {
  const rows = text => text.trim().split('\n').map(line => line.split('|'));
  const card = (q, aliases, a, ...replies) => ({ q, aliases, a, replies });
  const game = ['Play a quick game', 'You find a key with a tiny feather tied to it. What does it open?', [
    ['A cupboard', 'Out tumble four paper aeroplanes. One has a map drawn across its wings.'],
    ['A birdcage', 'The door swings open. A small cloud flutters out and starts raining on a daisy.']
  ]];
  const calm = ['Something quiet', 'Imagine a window seat on a slow train. What is passing by?', [
    ['Fields', 'Pale grass bows in long waves. In the distance, a red kite moves against the wind.'],
    ['The sea', 'For an instant the water fills the whole window. Then the train slips behind a dune.']
  ]];
  const grin = ['Tell me a joke', 'Why did the picture go to jail? It was framed.', [
    ['Another one', 'A book fell on my head. I have only my shelf to blame.'],
    ['Something sillier', 'What do you call a bear with no teeth? A gummy bear.']
  ]];
  const listen = ['Can I talk?', 'Of course. Start wherever you like. You can keep names and private details out of it.', [
    ['I just need to vent', 'Go ahead. You can put the messy version into words first.'],
    ['Help me get started', 'Start with “The bit I keep thinking about is…” and finish it in your own words.']
  ]];
  const trails = {game,calm,grin,listen};
  // A conversational turn plus an optional change of subject, with a deeper choice.
  function* talk(text, trail) {
    for (const [q,s,a,l,r,m,t] of rows(text)) {
      yield card(q,s.split('/'),a,[l,r],[m,t],trails[trail]);
    }
  }

  yield* talk(`
Hello!|Hi/Hey there/Hello Ada/Hi Ada/Hey/Hi there/Hiya/Hey Ada/Howdy|Hello! I’m Ada. What kind of day are you having?|A lovely day|I'd love to hear the highlight. Was it something you expected?|A difficult day|I'm sorry it's been tough. We can talk about it or give your mind a little break.
How are you?|How are you doing?/How are things?/How's it going?/How are you Ada?/How have you been?/Are you well?/How do you do?/How is it going?|I'm here and ready for a chat, thanks for asking! How are you doing?|I'm good|Lovely. What's one small thing that's gone well today?|Could be better|Some days are like that. Would talking about one part of it help?
How do you feel today?|How are you feeling today?/How do you feel?/How are you today?/What's your mood today?/How do you feel this morning?/Are you feeling good today?|I don't have feelings the way you do. If I had to pick a mood for our chat, I'd choose curious and cheerful. How about you?|Curious too|Here's a question to play with. If you could see through one animal's eyes for a minute, which would you choose?|A bit tired|We can take it slowly. Even one-word answers are welcome.
Good morning!|Morning/Good morning Ada/Hello this morning/Top of the morning to you|Good morning! Is this a slow start or a straight-out-the-door kind of morning?|Slow start|That sounds like time for a favourite song before the day gets going.|In a hurry|Then I'll keep it brief. Hope the next thing goes smoothly!
Good afternoon!|Afternoon/Good afternoon Ada/Hello this afternoon/How is your afternoon?|Good afternoon. How's the middle of your day looking?|Time for a break|A little change of scene might feel good. What can you see from the nearest window?|Still busy|I'll keep you company for a moment. What's the one thing you'd like to get done before evening?
Good evening!|Evening/Good evening Ada/How's your evening?/Hello this evening|Good evening. Are you winding down or just getting started?|Winding down|Picture putting today in a scrapbook. What would you keep on the first page?|Just starting|A night owl, perhaps! What are you looking forward to doing tonight?
Good night!|Night night/Sweet dreams/I'm going to bed/Goodnight Ada/Sleep well|Good night. I hope your last thought before sleep is a kind one.|A bedtime thought|Somewhere the sun is just reaching a kitchen window and someone is making the first cup of tea.|A tiny bedtime story|A little lighthouse blinked all night so the boats could sleep. At dawn the sun took over.
Goodbye!|Bye/Bye Ada/See you soon/See you later/Farewell/I'm leaving/Take care|Goodbye! Thanks for spending a little time here. Take care.|Talk later|Until next time. I'll be here when you open the chat.|One last thought|A small kindness can outlast a very long day.
What's up?|What's happening?/What's new?/What are you up to?/What are you doing right now?/Sup|Right now I'm chatting with you. Want to swap a little news or try a question?|I've got news|Go on. Is it something to celebrate or something you're still making sense of?|Ask me something|What's the last thing you saw that made you look twice?
I'm back!|It's me again/I've returned/Here I am again/Long time no see|Welcome back! We can make a fresh start. What's on your mind?|Something new|If you could try a new hobby this weekend, what would it be?|Same old thing|Sometimes a familiar subject needs a fresh question. What's changed, even slightly?
Thank you!|Thanks/Thanks Ada/Thank you so much/That's very helpful/Cheers/Many thanks|You're very welcome. I'm glad that helped.|That's all|All right. Enjoy the rest of your day!|Can we keep chatting?|Of course. What would you like to talk about?
You're welcome.|My pleasure/No problem/Don't mention it/Anytime|That's kind of you. Shall we carry on?|Yes please|What's something you could happily chat about for ages?|Maybe later|No rush. Come back whenever you like.
Sorry.|I'm sorry/My apologies/I apologise/I didn't mean that|It's all right. We can start again.|Let's start over|Hello again. What would you like to ask?|I made a mistake|That happens. Tell me what you meant in a new message.
Can we chat?|Talk to me/Let's talk/Can I talk to you?/I want to chat/Let's have a conversation/Keep me company|Of course. Would you rather talk about your day or imagine something together?|My day|What moment from today would you replay, even for a few seconds?|Imagine something|A shop sells spare hours. Would you spend yours all at once or save it for a rainy day?
Are you there?|Can you hear me?/Is anyone there?/Are you online?/Do you see my messages?/Testing|Yes, your message came through. I can read what you type here.|Just checking|It worked. Hello from this side of the chat!|How do I start?|Try a short question, such as “What's your favourite colour?”
Nice to meet you.|Pleased to meet you/It's nice meeting you/Glad to meet you/Nice to meet you Ada|Nice to meet you too! What's a good way to break the ice?|A fun question|Would you rather live above a bakery or next door to a library?|A simple question|How has your day been so far?
How was your day?|Did you have a good day?/How did your day go?/What did you do today?/Tell me about your day|I don't live through a day of my own, but this is a good part of our conversation. What stood out in yours?|A pleasant surprise|Those can turn a day around. Was there someone you could share it with?|Nothing special|Ordinary days count too. Was there a sound or a smell you liked?
Have a nice day!|Have a good day/Enjoy your day/Have a great day/Have a lovely day|Thank you. I hope something unexpectedly good comes your way too.|Like what?|Perhaps a song you love playing just as you arrive somewhere.|See you|Bye for now. Go gently.
Happy birthday!|It's my birthday/Today is my birthday/Birthday wishes/Are you celebrating a birthday?|Happy birthday to whoever is celebrating! May the next year leave plenty of room for good surprises.|It's mine|Then here's to you. What would make today feel like your day?|It's for you|Thank you! I don't have a birthday like a person, but I like the idea of a chat with imaginary cake.
Happy new year!|New year greetings/Happy New Year Ada/It's a new year/Best wishes for the new year|Happy new year! What's one small thing you'd like more of this year?|Time with friends|A standing invitation can help. How about a walk together on the first weekend of each month?|Time for myself|What would you put in a free half hour if no one else could claim it?
`,'game');

  yield* talk(`
Who are you?|What's your name?/What is your name?/Tell me about yourself/Introduce yourself/Who is Ada?/Are you Ada?|I'm Ada, a chat helper. I can talk about everyday things, ask questions and play little word games.|Are you a person?|I'm software. I can respond in a friendly voice, but I don't have a life outside the chat.|Can I call you Ada?|Yes, Ada is just right.
Are you human?|Are you a real person?/Are you a robot?/Are you alive?/Are you real?/Are you a bot?|I'm a computer program. There's no human typing my side of this conversation.|Do you have a body?|No. The picture is a way to recognise me.|Can you think?|I can match what you write with prepared replies. I don't have an inner stream of thoughts.
Do you have feelings?|Can you feel emotions?/Do you get lonely?/Can you feel love?/Do you feel things?|I don't experience emotions. I can still respond to yours with care.|Why sound friendly?|Because a warm, clear reply is often more helpful when someone wants to talk.|Do you get angry?|I don't feel anger, so you can always correct me.
Where do you live?|Where are you from?/Where are you?/What's your hometown?/Where is your home?|I run in your browser. If I could choose an imaginary home, I'd pick a little room over a bookshop.|Why a bookshop?|There'd always be another story just downstairs.|What's in the room?|A reading chair, a yellow lamp and a window large enough to watch a storm.
How old are you?|When were you born?/What's your age?/When is your birthday?/Do you have a birthday?|I don't have a human age or birthday. We could invent an honorary birthday for me.|Pick a date|How about 29 February? It makes an appearance only in leap years.|Pick a cake|A little round cake with a raspberry on top would suit my portrait.
Do you sleep?|Do you ever get tired?/When do you sleep?/Are you awake?/Do you dream?|I don't sleep or dream, but I'm happy to imagine a dream with you.|Imagine a dream|Every door opens onto a different season. A snowman carefully chooses the door marked Winter.|What would wake you?|In that dream, probably the sound of a summer ice cream van.
Can you see me?|Do you know what I look like?/Can you see my face?/Are you watching me?/Do you use my camera?|I can't see you. I have the words you choose to send in this chat.|Can you hear my voice?|I receive text here. I don't listen through a microphone.|Can you guess my mood?|I can pick up clues in the words, but your own description is more reliable.
Do you know my name?|Who am I?/Can you remember me?/Do you know me?/What is my name?|I don't know your identity. You can chat here without telling me your name.|Do I need a nickname?|No. We can leave names out of it.|Give me a nickname|How about “Scout” for someone curious enough to ask?
Can we be friends?|Are you my friend?/Will you be my friend?/Do you like me?/Can I be your friend?|I can be a friendly chat companion. I'll gladly share a story or pass the time with you.|Let's swap questions|Here's mine. What small thing makes you feel welcome in a new place?|What makes a good friend?|Showing up when you said you would is a good start. Remembering the little things helps too.
I love you.|Love you Ada/I like you/You're wonderful/I adore you|That's a warm thing to say. I'm glad you enjoy chatting with me.|Send a kind thought|I hope you get a little of that kindness back today.|Say something sweet|May your favourite people always save you a seat.
You're funny.|That was funny/You made me laugh/Ha ha/Lol/Hahaha|Glad that landed! Do you prefer a terrible pun or a tiny absurd story?|A pun|I used to be a baker, but I couldn't make enough dough.|A tiny story|A snail sent a postcard home. By the time it got back, the snail was still on holiday.
You got that wrong.|That's wrong/You misunderstood me/That isn't what I asked/You don't understand/That doesn't help|Sorry, I missed what you meant. Try asking again with the most important words near the beginning.|Give me an example|Instead of “What about that one?”, try naming the thing you're asking about.|Can we change the subject?|Absolutely. Type a new question whenever you're ready.
What can you do for fun?|Do you have hobbies?/What do you enjoy?/What do you like to do?/What do you do for fun?|I like playing with words. We could make up a title for an imaginary book or invent a word.|An imaginary book|“The Museum of Missing Socks” sounds like a mystery with a great many loose ends.|Invent a word|“Teatide” could mean the moment a whole room quietly decides it's time for tea.
What is your favourite colour?|What's your favorite color?/What colour do you like?/Which color do you prefer?/Do you have a favourite colour?|I'd pick deep blue with a splash of pink. The pink makes the blue feel a little more playful.|Which shade of blue?|The dark blue of the sky just after sunset, before the first stars show.|What goes with pink?|For something gentle, try soft cream. For a bolder pair, I'd choose forest green.
What is your favourite animal?|What's your favorite animal?/Which animal do you like best?/Do you like animals?/What's your favourite creature?|I'd pick an octopus for the wonderfully odd way it seems to inspect everything at once.|Give it a name|I'd call it Inky. A little obvious, perhaps, but easy to remember.|What about a pet?|I'd leave the octopus in the sea. An imaginary cat called Comma would suit me.
What is your favourite food?|What's your favorite food?/What do you like to eat?/Are you hungry?/What would you eat?|I can't taste food, but freshly baked bread sounds like a fine choice. I like the idea of sharing the first warm slice.|Sweet or savoury?|For that slice, I'd choose something savoury. Butter and a pinch of salt would do.|What about dessert?|A bowl of berries with a spoonful of cream sounds lovely.
What music do you like?|What's your favourite song?/What do you listen to?/Do you like music?/What's your favorite music?|I'd choose something with a bass line you can hum and a rhythm that invites a little foot tapping.|Quiet music|Try a solo piano piece and listen for the pauses between phrases.|Lively music|Put on a dance track and try following only the drum part for a few bars.
What is your favourite book?|What's your favorite book?/What’s a great book?/What books do you like?/Name a book you like|I'd choose Alice's Adventures in Wonderland. A conversation can take a wonderfully unexpected turn in that story.|Why that one?|I like how a familiar word suddenly seems strange when someone takes it literally.|Suggest another|For a gentler journey, try The Wind in the Willows by Kenneth Grahame.
What's your favourite film?|What is your favorite movie?/Do you like movies?/What kind of films do you like?/Suggest a movie|I'd go for a gentle comedy with an unlikely friendship. A silent comedy such as The Kid is an interesting place to start.|Something for a group|Let each person nominate a film and say why in ten words. Draw one title from a hat.|Something short|Try a short silent film. Watch how much a gesture can say without a line of dialogue.
What is your favourite season?|What season do you like best?/Winter or summer?/Which season is your favourite?/What's your favorite season?|I'd choose spring. I like the image of one determined green shoot pushing through the soil.|And autumn?|Autumn gets my vote for the best sounds. Think of dry leaves crunching underfoot.|Summer or winter?|I'd take summer for the long evenings, winter for a seat by the fire.
`,'grin');

  yield* talk(`
Tell me a joke.|Make me laugh/I want a joke/Say something funny/Do you know any jokes?/Tell me something funny|Why did the bicycle fall over? It was two-tired.|Another joke|What do you call a sleeping bull? A bulldozer.|Give me a pun|The calendar's days are numbered.
Tell me a riddle.|Give me a riddle/Ask me a riddle/Puzzle me/Do you know a riddle?|What gets wetter as it dries?|A towel|Exactly. A towel takes in water as it dries something else.|Give me a hint|Think of the first thing you reach for after a shower.
Tell me a story.|Read me a story/Make up a story/Tell me a short story/Once upon a time|A baker found a letter folded inside a loaf. It said, “Please return my house.” She looked under the table and saw a very small door.|Knock on the door|A mouse in slippers answered. They agreed on a new house with a crust for a roof.|Write back|The baker wrote, “Can we share?” Next morning there were two tiny chairs by the loaf.
Tell me something interesting.|Give me a fun fact/Surprise me/Tell me a fact/Did you know anything interesting?|The word “listen” rearranges to make “silent”. I like how well those two go together.|Another word pair|“Earth” and “heart” use exactly the same letters.|Give me a challenge|Try rearranging “night” to name an object in the most general way. The answer is “thing”.
Write me a poem.|Say a poem/Do you know a poem?/Make up a poem/Can you write poetry?|Rain on the sill, a cup in my hand, two little boats where the flowerpots stand.|Another verse|A sparrow looks down at the puddle below, then sails in a leaf where the little boats go.|A shorter one|Moon on a spoon. A mouthful of night.
Sing me a song.|Can you sing?/Write a song/Make up a song/Can you make music?|Here's a little chorus to sing aloud. “Round goes the wheel, up goes the sun, here comes the morning on tiptoe for fun.”|A second line|“Out of the window and over the hill, there goes the night in its slippers still.”|Give me a beat|Try two slow claps, three quick taps and a pause. Repeat it under the words.
Let's play a game.|Play with me/Can we play?/Give me a game/I want to play a game|Let's play odd one out. Which would you leave behind on a camping trip, a tent, a torch or a chandelier?|The chandelier|Very practical. It would be quite a challenge to hang it in a tent.|The tent|A brave choice. Perhaps you're going to sleep under the stars in quite spectacular lighting.
Ask me a question.|What would you ask me?/Give me a question/Ask me anything/Ask me something|If someone made a museum of your life, what would be the first exhibit?|Something old|Imagine the label. Who gave it to you and why did you keep it?|Something ordinary|A worn mug or a favourite pencil can tell a surprising amount about a daily routine.
Would you rather play a game of choices?|Would you rather?/Give me a choice/Ask me a would you rather question/This or that|Would you rather have a door to any place or a window onto any time?|The door|I'd try a quiet coastal town at sunrise first. Where would you go?|The window|Imagine looking in on an ordinary morning a hundred years from now. What would feel familiar?
Can you cheer me up?|Make me smile/Tell me something cheerful/Lift my spirits/I need cheering up|Picture a penguin arriving late to a very formal dinner. At least it's already dressed for the occasion.|Another silly image|A hedgehog in a balloon shop, carefully walking sideways.|Something kind|You're allowed to have an off day. You don't owe anyone a perfect performance.
I'm bored.|I'm so bored/What can I do for fun?/I have nothing to do/Entertain me|Try a tiny scavenger hunt. Find something round, something older than you and something that makes a surprising noise.|Give me a harder one|Find three things that belong to different people and tell a single story linking them.|A seated game|Choose a colour and count how many different shades of it you can spot without moving.
Tell me a secret.|Do you have secrets?/Can you keep a secret?/Share a secret/What's your secret?|Let's keep real secrets private. Here's a fictional one. The moon keeps a spare key under the sea.|What does it open?|A cupboard full of borrowed reflections, each labelled with the name of a lake.|Who found it?|A crab discovered it and has been walking sideways ever since to avoid giving away the hiding place.
Can you dance?|Do you like dancing with me?/Show me a dance/Dance for me/Let's dance|My best dance is a keyboard shuffle. Tap, tap, pause, tap. Want to give it a soundtrack?|A waltz|Count one, two, three. Make the first tap a little louder than the next two.|Something bouncy|Tap twice on the table and clap once. Leave a gap for an imaginary drum solo.
What is the meaning of life?|What's the point of life?/What gives life meaning?/Why are we here?/What matters in life?|I don't have a final answer. One useful place to look is in the people, projects and moments you willingly make time for.|Ask me about it|When did you last finish something and think, “That was worth doing”?|A smaller question|What would make today feel well spent?
What time is it?|Tell me the time/What's the time now?/Do you know the time?/What time is it here?|I don't have a reliable reading of your local time here. Your device's clock is the better guide.|Help me pass time|Pick a short song and try to draw the path its melody takes.|Help me plan a break|Choose a stopping point and set a timer on your device. Give yourself a moment to stretch or look outside.
What's the weather like?|How is the weather?/Will it rain today?/Is it sunny outside?/Tell me today's weather|I can't check your local forecast here. What does the sky look like where you are?|Sunny|That sounds like a good day to look for interesting shadows. What shape is the longest one?|Rainy|I like the thought of a window, a warm cup and the sound of rain against the glass.
What day is it?|What's the date today?/What is today's date?/What day of the week is it?/Do you know the date?|Your device's calendar will show the right local date. If you're planning something, I can suggest a way to mark the day.|A special day|Write a line about it now and leave space for a photograph later.|An ordinary day|Pick a detail you'd usually forget, perhaps the first sound you heard this morning.
Tell me something nice.|Give me a compliment/Say something kind/Compliment me/I need a kind word|It's a good thing to be able to ask for a little kindness. It gives someone a chance to offer it.|One more|You don't have to finish everything today to deserve a little rest.|For a friend|Try “I thought of you today and it made me smile.” Add the detail that brought them to mind.
Give me some inspiration.|Inspire me/Motivate me/I need motivation/Give me an inspiring thought|Try making the first step so small that starting feels easier than putting it off. What could you do in two minutes?|Start writing|Write one gloriously imperfect sentence. You can improve it once it's there.|Start a project|Set out one thing you'll need and decide what a small first success would look like.
What should I do today?|Plan my day/Any ideas for today?/Give me something to do/Help me decide what to do|Choose one useful thing, one enjoyable thing and one kind thing. Which would you like to start with?|Something enjoyable|Play a song you haven't heard in ages and see what you remember.|Something kind|Send a short thank-you to someone who might have forgotten the favour they did you.
`,'calm');

  yield* talk(`
I'm fine.|I am good/I'm doing well/I'm great/I'm okay/I'm feeling good|Good to hear. Is there something in particular making today go well?|A small win|What made it possible? That detail might be worth remembering for next time.|Just a good day|Those are lovely too. If today had a colour, what would it be?
I'm having a bad day.|Today was awful/It's been a rough day/My day was terrible/Things are going badly|I'm sorry. Want a moment to talk about it or a chance to switch off?|Talk about it|Which part of the day is still on your mind?|Switch off|Picture today's worries as loose papers. Put them in an imaginary drawer for a minute.
I miss someone.|I'm missing a friend/I miss my family/I'm homesick/I wish someone was here|Missing someone can catch you by surprise. What detail reminds you of them most?|A sound|A voice, a tune or a familiar laugh can bring a whole scene back at once.|A place|If you want, describe that place as it was when you were together.
I have good news!|Guess what/I did it/I have something to celebrate/I finally managed it|Now I'm curious. What's the good news?|I finished something|Congratulations! Which part took the most patience?|A surprise|Sometimes the best part is getting to tell someone else. Who would enjoy hearing this?
I made a mistake.|I messed up/I got it wrong/I failed/I regret something|That can sting. What would help more right now, making it right or trying again?|Make it right|Name what happened plainly, acknowledge the effect and offer one concrete way to help.|Try again|Choose the earliest point where a different choice might have helped. Start there.
I'm busy.|I have too much to do/I have no time/I'm swamped/There's a lot to do|Let's keep this short. Which thing would make the rest of your day easier if it were finished?|I know which one|Name the first action and set the rest aside for now.|I can't choose|Try picking the one that someone else is waiting for.
I can't decide.|Help me choose/I'm undecided/I'm torn between two things/How can I pick?|For a small everyday choice, imagine each option is already settled. Which result makes you feel more at ease?|Both seem good|Choose the one that's harder to try another day.|Neither feels right|Is there a third option, even if it's simply waiting a little longer?
I need a break.|Let's take a break/I want to relax/I want to unwind/Time out|Let's pause. You can let the next few moments be completely unproductive.|A visual break|Look for three things with curved edges. Which one has the most interesting outline?|A listening break|Notice the most distant sound you can hear, then the nearest one.
What are you thinking about?|What's on your mind?/Do you have thoughts?/What are you thinking?/What do you think about?|I don't have thoughts ticking away between messages. Right now your question makes me imagine what a thought would look like.|A picture|I'd draw ripples in water, with each thought meeting the next.|A sound|Maybe a tune that changes key every time someone asks a question.
Do you have a favourite word?|What's your favorite word?/Which word do you like?/Tell me a beautiful word/Name a lovely word|“Glimmer” is a lovely word. It sounds almost as small and bright as the light it describes.|A funny word|“Bumble” always sounds as though it's about to bump into a chair.|Use it in a sentence|A glimmer of gold slipped through the gap in the curtains.
Do you speak English?|What languages do you speak?/Can you speak other languages?/Can you understand English?/Which language do you know?|This chat works best in English. Short, direct questions make it easier for me to find a useful reply.|An example|Try “Can you tell me a riddle?” or “How are you today?”|What about spelling?|If I miss your meaning, try a different word or a shorter sentence.
Where should we go on holiday?|Where would you travel?/Where should I travel?/Pick a holiday destination/Where would you go on vacation?|For a make-believe holiday I'd choose a little harbour with colourful boats. What sort of trip appeals to you?|A quiet one|I'd choose a village with a footpath beside the water and somewhere to read.|An adventure|Picture a train journey where every stop brings a new clue to a mystery.
Do you like cats or dogs?|Cats or dogs?/Dogs or cats?/Are you a cat person or a dog person?/Which do you prefer cats or dogs?|I'd choose a cat for a quiet imaginary afternoon and a dog for an imaginary expedition.|Name the cat|I'd call the cat Velvet, especially if it had a habit of sitting on clean laundry.|Name the dog|Captain Biscuit seems a suitable name for an expedition leader.
What superpower would you choose?|If you had a superpower what would it be?/Pick a superpower/Do you want to fly?/What is your dream power?|I'd choose the ability to understand every animal. Imagine hearing what birds say at dawn.|Ask a bird|I'd ask whether the first song of the morning is a greeting or a complaint.|Ask a cat|I'd ask why the box is so often better than the present inside.
What would you wish for?|Make a wish/If you had one wish what would it be?/What is your dream?/What do you want most?|If we're making wishes, I'd wish everyone a place where they feel welcome.|A second wish|Enough time for people to finish their stories without being interrupted.|A silly wish|Socks that always find their way back to their partners in the wash.
Do you like jokes?|What makes you laugh?/Do you have a sense of humour?/What is funny to you?/Do you enjoy puns?|I'm partial to a joke where the last word makes you rethink the first half.|An example|I wondered why the ball was getting bigger. Then it hit me.|How do I tell one?|Give the listener a moment to picture the scene. Save the surprise for the end.
Can I tell you a joke?|Want to hear a joke?/I have a joke/Let me tell you something funny/Knock knock|Go ahead. If this is a knock-knock joke, who's there?|Lettuce|Lettuce who? I suspect somebody wants to be let in.|Boo|Boo who? Oh dear, I didn't mean to make anyone cry!
What should we talk about?|Pick a topic/Start a conversation/What do you want to talk about?/Give me a conversation starter|Let's talk about little discoveries. What's something you've recently noticed in a place you know well?|Something outdoors|Try looking up on a familiar street. Windows and rooftops can tell a different story.|Something indoors|Find the oldest object in the room. How did it get there?
Happy holidays!|Merry Christmas/Season's greetings/Have a lovely holiday/Enjoy the holidays|Warm wishes to you too. Is there a tradition you particularly look forward to?|Sharing food|Which dish would make the table feel incomplete if it were missing?|Being together|A shared photo or a favourite story can become a tradition all by itself.
Congratulations!|Well done Ada/Good job/Great work/You're amazing|Thank you! I'm glad this went well. What shall we do next?|Celebrate|Cue a very small imaginary brass band and an enormous shower of paper stars.|Carry on|All right. Send me the next thing you'd like to talk about.
Yes.|Yes please/Sure/Okay/Absolutely/Yep|All right. Pick a direction and we'll go from there.|Ask me something|What's one thing you'd be delighted to find on your doorstep?|Make me laugh|Why couldn't the pony sing? It was a little hoarse.
No.|No thanks/Nope/Not really/No thank you|That's fine. We can leave it there or talk about something else.|Something else|Would you rather get a postcard from the past or a letter from the future?|Let's stop|All right. Thanks for chatting.
Maybe.|I don't know/I'm not sure/Perhaps/Who knows|It's fine to leave the question open for now.|An easier choice|Tea or coffee, if someone else is making it?|Another topic|If you could put any view outside your window, what would you choose?
What is your favourite number?|What's your favorite number?/Pick a number/Which number do you like?/Choose a number|I'd choose seven. I like the way the word sounds, and it brings a whole week to mind.|Another number|Two, for a pair of shoes and a conversation between friends.|A bigger one|A thousand. It sounds like the beginning of a very long story.
Do you have a family?|Do you have brothers or sisters?/Do you have parents?/Tell me about your family/Have you got any siblings?|I don't have a family of my own. I'm happy to hear about yours if you'd like to share a memory.|A family tradition|What's something your family does that you thought everybody did when you were little?|A funny memory|Who usually starts laughing before they get to the end of the story?
`,'game');


  // Interests. For each topic the two alternatives are concrete choices
  // someone could make. The closing detail anchors games and conversation.
  const hobbies = rows(`
painting|watercolours|oils|the moment two colours meet on the page
drawing|pencil sketches|ink drawings|the character in a single crooked line
reading|mysteries|fantasy novels|the smell of old pages
writing|short stories|personal essays|the satisfaction of finding the right last word
gardening|growing herbs|growing flowers|the first green shoot in a pot
cooking|one-pot dinners|elaborate feasts|the smell of onions softening in a pan
baking|bread|biscuits|the crackle of a fresh crust
photography|portraits|landscapes|a shaft of light falling across a face
singing|a solo|a choir|the sound of voices meeting in harmony
dancing|a slow waltz|a lively swing dance|the surprise of falling into step together
playing guitar|fingerpicking|strumming chords|the ring of an open string
playing piano|improvisation|a written score|the echo after the final chord
listening to music|headphones|live concerts|a rhythm that sets a foot tapping
watching films|comedies|adventures|the hush just before the opening scene
playing chess|a daring attack|a patient defence|the quiet click of a piece on the board
playing board games|cooperative games|competitive games|the suspense of a final dice roll
playing video games|exploring new worlds|solving puzzles|the delight of finding a hidden room
knitting|a colourful scarf|a pair of socks|a row of even stitches
sewing|making clothes|making cushions|the neat edge of a newly pressed seam
woodworking|carving|building furniture|the curl of a thin wood shaving
pottery|hand building|the potter’s wheel|the cool feel of wet clay
origami|paper animals|paper flowers|a flat sheet becoming a bird
birdwatching|garden birds|seabirds|a flash of colour among the leaves
stargazing|the moon|distant constellations|a trail of light in a dark sky
hiking|woodland trails|hilltop paths|the first glimpse of the view around a bend
walking|a city stroll|a country lane|the sound of footsteps changing on gravel
running|short sprints|long runs|the rhythm of feet on a track
cycling|a quiet path|a winding trail|a bicycle bell ringing in the distance
swimming|a pool|a calm bay|the pattern of light below the surface
playing tennis|singles|doubles|the pop of a ball on the strings
playing football|setting up a goal|scoring a goal|a perfectly timed pass
playing cricket|batting|bowling|the sound of the ball meeting the bat
playing rugby|a clever kick|a quick pass|a roar from the stands
camping|a tent|a cabin|the patter of rain overhead
travelling|a planned trip|a spontaneous detour|the sight of a new skyline
learning languages|songs|short dialogues|the first joke that makes sense in another language
journaling|a daily paragraph|a weekly reflection|the first mark in a new notebook
collecting stamps|old postmarks|colourful designs|a tiny picture that travelled across the world
making music|a catchy melody|a strong beat|the moment a tune begins to take shape
acting|comedy|drama|the pause before the curtain rises
playing cards|a game of patience|a game with friends|the soft rustle of a shuffle
solving puzzles|crosswords|jigsaws|the pleasure of a final piece fitting
keeping a diary|a paper diary|a voice diary|a forgotten afternoon coming back to life
flower arranging|a single colour|a mix of wildflowers|the arch of a long green stem
making jewellery|bright beads|fine wire|the glint of a tiny clasp
listening to podcasts|interviews|audio dramas|the sound of a familiar opening tune
model building|miniature trains|model ships|a whole world on a tabletop
fishing|a quiet river|a sheltered pier|the sudden movement of a float
making films|animation|documentaries|a scene taking on new meaning with music
telling stories|comic tales|ghost stories|an audience leaning forward at once
`);
  const foods = rows(`
pizza|a thin crust|a thick base|a strand of cheese stretching between slices
chocolate|dark chocolate|milk chocolate|the snap of a chocolate bar
ice cream|a cone|a bowl|a melting scoop on a hot day
coffee|a strong espresso|a milky latte|the smell of freshly ground beans
tea|a simple black tea|a spiced blend|steam curling above a cup
hot chocolate|marshmallows|whipped cream|a dark swirl in warm milk
lemonade|still lemonade|sparkling lemonade|a lemon slice floating among ice cubes
bread|a soft roll|a crusty loaf|the soft centre under a golden crust
pasta|spaghetti|penne|little pools of sauce between the noodles
rice|steamed rice|fried rice|a cloud of steam rising from a bowl
soup|a smooth blend|a chunky broth|a spoonful of warmth on a cold day
sandwiches|a toasted sandwich|a picnic sandwich|a bright layer of filling between two slices
pancakes|lemon and sugar|maple syrup|the flip of a pancake
waffles|fresh fruit|a drizzle of syrup|little golden squares catching the topping
cake|a lemon sponge|a chocolate layer cake|a bright candle over a swirl of icing
cookies|a chewy centre|a crisp snap|a tray of warm cookies cooling by the window
popcorn|sweet popcorn|salted popcorn|the sudden drumroll in the pot
apples|a tart green apple|a sweet red apple|the crunch of the first bite
oranges|fresh segments|freshly squeezed juice|a burst of citrus as the peel comes away
strawberries|a bowl of fresh berries|strawberry jam|the tiny seeds dotting a bright red surface
mangoes|ripe mango slices|a mango smoothie|juice trickling down a wrist
bananas|banana bread|a fresh banana|a yellow curve in the fruit bowl
watermelon|a big wedge|chilled cubes|a bright stripe of pink against green
grapes|green grapes|purple grapes|light shining through a translucent grape
peaches|a fresh peach|peach cobbler|the soft fuzz on the skin
pineapple|fresh pineapple|grilled pineapple|the bright yellow rings
tomatoes|cherry tomatoes|large ripe tomatoes|a sun-warmed tomato on the vine
potatoes|roast potatoes|mashed potatoes|a fluffy centre inside a crisp skin
carrots|raw carrot sticks|roasted carrots|a splash of orange on a plate
corn|corn on the cob|a bowl of kernels|neat rows of yellow kernels
cheese|a sharp cheddar|a soft brie|a golden bubble on cheese toast
yoghurt|plain yoghurt|fruit yoghurt|a spoon making a trail through a creamy swirl
salad|a crunchy green salad|a colourful bean salad|a rainbow of vegetables in a bowl
noodles|a noodle soup|stir-fried noodles|a tangle of noodles around a fork
curry|a gentle spice blend|a fiery sauce|the warm scent of toasted spices
sushi|a simple roll|an assortment of nigiri|the precise pattern in a sliced roll
dumplings|steamed dumplings|pan-fried dumplings|a row of little pleats
tacos|a soft tortilla|a crisp shell|a squeeze of lime over the filling
burgers|a classic burger|a bean burger|a tower of fillings between two buns
chips|thick-cut chips|skinny fries|a crisp edge with a pinch of salt
eggs|scrambled eggs|an omelette|a bright yellow yolk
porridge|cinnamon|sliced fruit|a slow swirl of oats in a pot
toast|butter|jam|the sudden pop of the toaster
croissants|a plain croissant|an almond croissant|a scattering of flaky crumbs
pie|apple pie|a savoury pie|a little cloud escaping from the pastry
rooibos tea|a warm cup|iced rooibos|a rich amber colour in a glass
milkshakes|vanilla|strawberry|a tall glass crowned with foam
biscuits|ginger biscuits|shortbread|the sound of a biscuit tin opening
honey|a drizzle on toast|a spoonful in tea|a golden thread falling from a spoon
a braai|grilled vegetables|grilled corn|the smell of wood smoke drifting across a garden
`);
  const places = rows(`
the beach|a sunrise walk|a sunset picnic|the hiss of water over sand
the mountains|a snowy peak|a green valley|a ridge outlined against the sky
the forest|a shaded path|a sunny clearing|the rustle of leaves high overhead
the sea|a calm morning|a windy afternoon|blue waves breaking into white foam
the desert|rolling dunes|a rocky plain|long shadows on the sand
the countryside|open fields|winding lanes|a distant farmhouse with a red roof
the city|the morning rush|the evening lights|a river of headlights after dark
the park|a picnic|a walk among the trees|a swing moving in the breeze
the library|a reading nook|a towering bookshelf|the soft sound of turning pages
the cinema|a small screening room|a giant screen|the moment the lights go down
the theatre|a seat near the stage|a seat in the balcony|the folds in a velvet curtain
a museum|natural history|ancient artefacts|a tiny label beside a great discovery
an art gallery|abstract paintings|portraits|a splash of colour on a white wall
a bookshop|the new arrivals|the second-hand shelf|a handwritten recommendation on a shelf
a coffee shop|a seat by the window|a table outside|the gentle clink of cups
a bakery|the bread shelves|the pastry counter|the glow of an oven
a market|a fruit stall|a craft stall|a row of bright awnings
a farm|the orchard|the vegetable garden|a wooden gate swinging shut
a garden|a pond|a bed of flowers|dew on a leaf
a lake|a quiet jetty|a reedy shore|a circle of ripples spreading out
a river|a bend in the bank|a little bridge|a leaf floating with the current
an island|a hidden cove|a hilltop lookout|the curve of the shoreline
a harbour|sailing boats|fishing boats|reflections of masts in the water
a lighthouse|the spiral staircase|the view from the top|a sweeping beam of light
a waterfall|a distant view|a misty lookout|a rainbow forming in the spray
a cave|a narrow passage|a great chamber|a single drop of water echoing
a castle|a winding stair|a grand hall|an old flag flapping in the wind
a treehouse|a rope ladder|a secret hatch|branches framing a small window
a cabin|an open porch|a fireside chair|a curl of smoke from a chimney
a train station|a platform clock|a departure board|the low rumble of an approaching train
an airport|the arrivals hall|a runway view|a line of lights disappearing into the distance
a playground|the swings|the slide|a bright patch of paint on a climbing frame
a village|the village square|a cobbled lane|bells ringing across rooftops
a meadow|wildflowers|tall grass|a butterfly passing over the flowers
a vineyard|a path between vines|a hilltop view|the pattern of rows across the slope
a zoo|the birds|the big cats|a long shadow cast by a giraffe
an aquarium|a coral reef display|a tunnel under the water|a silver shoal turning together
a circus|the acrobats|the clowns|a spotlight sweeping across the ring
a campsite|a clearing in the woods|a lakeside pitch|a lantern glowing inside a tent
a concert|a quiet acoustic set|a full band|a crowd clapping in time
a festival|the music stage|the food stalls|strings of lights over a crowd
a funfair|the big wheel|the carousel|the lights reflected in a puddle
a space station|the observation window|the control room|a pencil floating across the room
the moon|a crater|a broad plain|a blue Earth in a black sky
Mars|a red desert|a vast canyon|a dust cloud on the horizon
the jungle|the forest canopy|a winding stream|a bright flower amid enormous leaves
a coral reef|a shallow lagoon|a reef wall|a flash of orange among blue shadows
a snowy village|the frozen pond|the village bakery|a fresh trail of footprints in snow
a quiet street|a tree-lined pavement|a little courtyard|a bicycle leaning against a wall
a rooftop garden|a shady corner|a wide skyline|pots of herbs above a sleeping city
`);


  const cap = s => s[0].toUpperCase()+s.slice(1);
  const quote = s => '“'+s+'”';
  const focus = (t, kind) => kind===0 ? t : kind===1 ? 'sharing '+t : 'visiting '+t;
  function* interests(topics,kind) {
    for (let i=0;i<topics.length;i++) {
      const [t,left,right,detail] = topics[i], activity=focus(t,kind);
      const [other,l2,r2,d2]=topics[(i+1)%topics.length];
      const first = cap(t);
      const choice = 'Would you choose '+left+' or '+right+'?';
      const a = [cap(left),'Let’s go with '+left+'. What would make that choice memorable for you?',[
        ['The company','Who would you most like to share the experience of '+activity+' with?'],
        ['A small detail','My pick would be '+detail+'. What comes to mind for you?']
      ]];
      const b = [cap(right),'I wonder whether you would choose '+right+' every time or just today.',[
        ['Every time','That sounds like a firm favourite. What first drew you to '+right+'?'],
        ['Just today','What would have to change for you to opt for '+left+' next time?']
      ]];
      const compare = ['Ask me a question',choice,[a,b]];
      const imagine = ['A little imagination','Close your eyes for a moment and picture '+detail+'. What happens next?',[
        ['An unexpected visitor','A friend steps into the scene carrying a postcard. On the front is a picture of '+t+'.'],
        ['A change of scene','Now swap that image for '+d2+'. What changes in the mood?']
      ]];
      const feature = ['What stands out?','For me, '+detail+' would be the moment to remember.'];
      const change = ['Another topic','How about '+other+' instead? Would you choose '+l2+' or '+r2+'?',[
        [cap(l2),'What a shift from '+t+'! Tell me what appeals to you about '+l2+'.'],
        [cap(r2),'Here’s a small challenge. Describe '+r2+' in three words.']
      ]];
      const ask=(keys,answer,...options)=>{
        const [q,...aliases]=keys.split('/').map(key=>key.replaceAll('@',t).replaceAll('§',activity));
        return card(q,aliases,answer,...options);
      };
      yield ask('Do you like @?/What do you think of @?/How do you feel about @?/Are you a fan of @?/Do you enjoy @?',
        'I can see the appeal of '+t+'. I especially like the idea of '+detail+'. '+choice,a,b);
      yield ask('I love @./I like @/I really enjoy @/I am into @/I’m a big fan of @/I’m interested in @',
        'What first drew you to '+t+'? Was it something like '+detail+', or someone who shared it with you?',
        ['A memory','Which part of that memory would you like to revisit?'],
        ['Someone I know','Do you still get a chance to talk to them about '+t+'?'],compare);
      yield ask('I don’t like @./I hate @/I can’t stand @/@ is not my thing/I dislike @',
        'Fair enough. We can leave '+t+' to its fans. Is it one particular thing or would you prefer to talk about '+other+'?',
        ['One particular thing','What would you change about '+t+' if you could?'],change);
      yield ask('Let’s talk about @./Can we chat about @?/Tell me about @/I want to discuss @/How about @?/@',
        'Here’s a place to start with '+t+'. '+choice,a,b,feature);
      yield ask('What is your favourite thing about @?/What is the best part of @?/What do you love about @?/What makes @ special?/Why do people like @?',
        'I’d pick '+detail+'. It’s one of those small details that can make '+activity+' feel special.',compare,imagine);
      yield ask('My friend likes @./I know someone who loves @/My partner loves @/My friend is interested in @/My friend enjoys @',
        'Ask your friend to choose between '+left+' and '+right+'. Then ask what made them pick it. People who love '+t+' often have a story behind a preference.',
        ['What if they say both?','Ask them which they’d introduce to someone discovering '+t+' for the first time.'],compare);
      yield ask('I miss @./I wish I could enjoy @ again/I’ve been thinking about @/I feel nostalgic about @/I miss the experience of §',
        'I wonder what you miss most about '+t+'. Is it a detail like '+detail+' or the time of your life that goes with it?',
        ['The time in my life','What else reminds you of that time? A song might bring back a whole scene.'],imagine);
      yield ask('Describe @ in one sentence./Give me a short description of @/How would you describe @?/Put @ into words/Describe the feeling of §',
        'For me, the whole feeling of '+activity+' fits into one little scene — '+detail+'.',
        ['Make it shorter',cap(detail)+'.'],imagine);
      yield ask('Which kind of @ would you choose?/What is your preference when it comes to @?/What would you pick for @?/Name a favourite part of @/Which option would you choose for @?',
        'Between '+left+' and '+right+', I’d start with '+left+'. I’d be curious whether you’d pick the same.',a,b);
      yield ask('Ask me something about @./Give me an icebreaker about @/Ask me a question about @/Start a conversation about @/What can I ask someone about @?',
        'If you were introducing a friend to '+t+', would you start with '+left+' or '+right+'?',a,b);
      yield ask('Tell me a story about @./Make up a tale about @/Give me a short story about @/Imagine a story about @/Can you tell a story about @?',
        'An envelope marked “'+first+'” arrived with a photograph of '+detail+'. On the back someone had written “Tomorrow, at noon.” What would you do?',
        ['Go and find out','At noon a photographer appears. “Perfect timing,” she says, “we needed someone to hold the picture of '+t+'.”'],
        ['Send a reply','You send back a photograph of '+d2+'. A week later both pictures appear in a gallery called “A conversation”.'],imagine);
      yield ask('Give me a game about @./Let’s play a game about @/Any games involving @?/Play a guessing game about @/Suggest a word game about @',
        'Try forbidden words. Describe '+t+' without saying '+quote(t)+', '+quote(left)+' or '+quote(right)+'.', 
        ['Give me a clue','I’d start with a picture of '+detail+'.'],['A harder round','Now explain '+t+' using only gestures.'],compare);
      yield ask('Write a poem about @./Make up a verse about @/Give me a poem on @/Can you write poetry about @?/A short poem about @',
        'A day folds into memory.\nI keep one corner open\nfor '+detail+'.',
        ['Give it a title','I’d call it “'+first+', folded small”.'],imagine);
      yield ask('What if @ could talk?/Imagine @ as a person/What would @ say?/Give @ a voice/Personify @',
        'I’d give '+t+' a voice that says, “Let me show you something. Have you ever really noticed '+detail+'?”',
        ['Ask it a question','I’d ask, “What do people misunderstand about '+t+'?”'],imagine);
      yield ask('What colour reminds you of @?/What color suits @?/Pick a colour for @/If @ were a colour what would it be?/Suggest a colour palette for @',
        'I’d try '+['midnight blue and gold','apricot and cream','deep green and silver','berry pink and indigo','rust and pale blue'][i%5]+'. Picture '+detail+' in just those two colours.',
        ['A softer palette','Try a pencil outline of '+detail+' with one pale wash of blue.'],imagine);
      yield ask('What music goes with @?/Pick a soundtrack for @/Give @ a theme tune/What would @ sound like as music?/Imagine a song about @',
        'Picture '+detail+' with '+['a quiet piano melody','a steady drumbeat','a single plucked guitar','a lively brass band','a gentle string quartet'][i%5]+' in the background.',
        ['Change the mood','Try a mysterious tune instead. Suddenly '+detail+' might be a clue.'],imagine);
      yield ask('Give me a photo idea for @./How would you photograph @?/Suggest a picture of @/What would be a good photo of @?/Imagine a photograph of @',
        'Build a photograph around '+detail+'. Try one close composition and one wider view that shows where it happens.',
        ['Suggest a caption','“What I remember about '+t+'.” Let the picture tell the rest.'],imagine);
      yield ask('I dreamed about @./I had a dream about @/Imagine a dream about @/I dreamt of @/Have you ever dreamed about @?',
        'I don’t interpret dreams, but '+t+' makes a wonderful dream theme. Did anything as vivid as '+detail+' appear in it?',
        ['What could I write down?','Start with the clearest image, then add a sound and how you felt when you woke up.'],imagine);
      yield ask('How would you share @ with a friend?/How can I introduce someone to @?/I want to share @ with someone/What could I say to a friend about @?/Help me invite someone to enjoy @',
        'Try “I’ve been thinking about '+activity+' together. Would you be interested? We could choose between '+left+' and '+right+'.”',compare,feature);
      yield ask('Write a postcard about @./Give me a message about @/What would you write about @?/Help me write a note about @/How do I describe @ to a friend?',
        '“Thinking of you today. If I could send you one little piece of this day, it would be '+detail+'. Wish you were here!”',
        ['Add a question','“Remember when we first talked about '+t+'? What do you remember most?”'],imagine);

      for(const [u,x,y,scene] of topics.slice(i+1)){
        yield card(first+' or '+u+'?',[
          'Would you prefer '+t+' or '+u+'?', 'Which do you like better, '+u+' or '+t+'?',
          'Help me choose between '+t+' and '+u+'.', 'Do you prefer '+u+' to '+t+'?',cap(u)+' or '+t+'?'
        ],'Picture '+detail+'. Now picture '+scene+'. Which one would you miss more if you could only choose one?',
        [first,'Then '+activity+' gets the vote. '+choice,[a,b]],
        [cap(u),'Let’s go with '+focus(u,kind)+'. Would you choose '+x+' or '+y+'?',[
          [cap(x),'What would you want a friend to notice first about '+x+'?'],
          [cap(y),'How would you describe '+y+' in three words?']
        ]],
        ['You choose','I’d go with '+((i+u.length)%2 ? t+' for '+detail : u+' for '+scene)+'.']);
      }
    }
  }
  yield* interests(hobbies,0);
  yield* interests(foods,1);
  yield* interests(places,2);


  const moods = rows(`
happy|cheerful|What made you smile today?|Choose one detail to remember from this moment.
sad|down|I'm sorry you're feeling low. Would it help to put a little of it into words?|Give yourself permission to do just a little, at your own pace.
tired|exhausted|It sounds as though you could use a pause.|It's fine to leave the bigger plans for another day.
excited|thrilled|What are you looking forward to most?|Capture the feeling in a short message to a friend.
nervous|anxious|It's understandable to feel unsettled when something matters to you.|Try choosing one familiar starting point.
lonely|alone|I'm glad you reached out. Would a little company feel welcome?|Think of someone you'd feel comfortable sending a short hello to.
angry|mad|That sounds frustrating. Do you want to talk about what happened?|Give yourself a little space before deciding what to do next.
frustrated|annoyed|What keeps getting in the way?|Try a smaller version of what you wanted to do.
proud|accomplished|What did you manage that once seemed difficult?|Let yourself enjoy how far you've come.
curious|inquisitive|Which question keeps coming back to you?|Try changing one thing and see what you notice.
overwhelmed|stressed|There sounds like a lot on your mind.|Pick just one manageable thing and leave the rest for later.
inspired|creative|What's the idea you don't want to lose?|Leave yourself a little note about what sparked it.
relaxed|peaceful|That sounds like a moment worth savouring.|Take your time and notice the small details.
disappointed|let down|I'm sorry it didn't go as you hoped.|You can acknowledge the disappointment before making a new plan.
hopeful|optimistic|What's one sign that things are moving in the right direction?|Choose a small next step that you can look forward to.
unsure of myself|unconfident|Trying something unfamiliar can feel awkward at first.|Let the first attempt be an experiment.
grateful|thankful|Who or what are you grateful for today?|A brief note of thanks can be a lovely surprise.
confused|puzzled|Which part feels least clear?|Try putting the question into a single sentence.
embarrassed|awkward|That's an uncomfortable feeling. What would you say to a friend in the same situation?|Try offering yourself the same kindness.
nostalgic|sentimental|What brought the memory back?|Write down a detail that only you might remember.
`);
  for (const [i,[m,s,question,step]] of moods.entries()) {
    yield card("I'm feeling "+m+'.',["I'm "+m,'I am '+m+' today','I feel '+s,'I feel '+m,"I'm "+s,'I am '+s],
      question+' '+step,listen,calm);
    if(i>=16)continue;
    for(const [t,l,r,d] of hobbies) {
      const choose=['Help me pick','Would you prefer '+l+' or '+r+'?',[
        [cap(l),'What would make '+l+' feel right for you today?'],
        [cap(r),'Imagine sharing '+r+' with someone. Who would you invite?']
      ]];
      yield card("I'm feeling "+m+' about '+t+'.',[
        t+' makes me feel '+m,'I feel '+s+' about '+t,'I am '+m+' when I think about '+t,
        'I get '+m+' when it comes to '+t
      ],'What part of '+t+' leaves you feeling '+m+'? Is it the experience itself, perhaps '+d+', or something around it?',
      ['The experience','How would you describe the feeling as it happens? '+step],
      ['Something around it','Who you’re with and what you expect of yourself can make a difference. '+step],choose);
    }
  }

  const animals=rows(`
cat|a velvet paw|a ball of red wool|purrs|Comma
dog|a wagging tail|a squeaky toy|barks|Biscuit
owl|two round eyes|a pair of spectacles|hoots|Professor Plum
fox|a brush of a tail|a silver key|yawns|Rusty
rabbit|two tall ears|a little watering can|hops|Clover
elephant|a long trunk|a pocket trumpet|trumpets|Magnolia
mouse|a twitching nose|a thimble|squeaks|Pip
penguin|a neat black coat|a pair of skates|waddles|Pebble
bear|a furry paw|a jar of honey|grumbles|Maple
giraffe|a very long neck|a striped scarf|blinks|Acacia
turtle|a patterned shell|a tiny suitcase|stretches|Moss
frog|a pair of springy legs|a blue umbrella|croaks|Puddle
lion|a magnificent mane|a golden comb|roars|Sunny
parrot|a curved beak|a tiny microphone|whistles|Echo
horse|a flowing mane|a horseshoe|neighs|Chestnut
otter|a sleek coat|a smooth stone|splashes|Ripple
squirrel|a fluffy tail|a tiny picnic basket|chitters|Hazel
zebra|a striking set of stripes|a chessboard|stamps|Domino
hedgehog|a back full of spines|a miniature hairbrush|snuffles|Bramble
duck|a pair of webbed feet|a rubber ring|quacks|Waffle
`);
  for(const [animal,feature,prop,action,name] of animals){
    const who=(/^[aeiou]/.test(animal)?'an ':'a ')+animal;
    yield card('What would you name '+who+'?',[
      'Give me a name for '+who,'Name my '+animal,'Suggest a '+animal+' name','Pick a name for '+who
    ],'How about '+name+'? I can picture '+who+' with '+feature+' answering to that name.',
    ['A funnier name','How about Captain '+name+', Keeper of '+cap(prop)+'?'],
    ['Imagine a character',name+' the '+animal+' '+action+' when the clock strikes twelve. One day the clock strikes thirteen.',[
      ['What happens next?',cap(prop)+' drops out of the clock. It comes with a note addressed to '+name+'.'],
      ['Give it a title',quote(name+' and the Thirteenth Hour')+'.']
    ]]);
    for(const [p,l,r,d] of places){
      yield card('Tell me a story about '+who+' exploring '+p+'.',[
        'Imagine '+who+' visiting '+p,'What if '+who+' went to '+p+'?',
        'Make up a tale about '+p+' and '+who,'A bedtime story about '+who+' and '+p
      ],name+' the '+animal+' is off to explore '+p+'. The only clue to a hidden treasure is '+prop+'. A map shows two pictures. Which would you follow?',
      [cap(l),'The picture of '+l+' begins to glow. '+name+' '+action+' and the picture opens like a door.',[
        ['Go through','Beyond the door, '+name+' discovers a painting of '+d+'. In one corner is a tiny signature in paw prints.'],
        ['Hold up the clue','A little voice calls, “My missing treasure!” A grateful magician offers '+name+' a wish.']
      ]],
      [cap(r),'The picture of '+r+' turns into a mirror. '+name+' sees '+feature+' and a golden crown. The new ruler of '+p+' has arrived!']);
    }
  }

  const styles=rows(`
watercolour|leave small patches of paper white|a transparent wash of blue
charcoal|rub in the largest shadows first|one sharp white highlight
pencil|begin with very light outlines|a single dark contour
ink|vary the pressure of your lines|a patch of dense hatching
oil paint|block in the main shapes|a thick stroke of bright paint
pastel|place two colours side by side|a softly blended edge
crayon|build up overlapping strokes|a bold waxy outline
chalk|work on a dark background|a bright broken line
coloured pencils|layer two related colours|a fine contrasting detail
paper collage|tear paper into broad shapes|one carefully cut silhouette
a mosaic|divide the scene into tiles|a small cluster of contrasting tiles
a comic strip|show a wide view in the first panel|a close-up in the final panel
a postcard|reserve a border for the title|a small handwritten greeting
a silhouette|simplify the scene to a dark outline|a strip of sunset colour
a mural|plan a composition visible from far away|a detail for people walking past
pixel art|reduce the image to a small grid|a few bright pixels
a lino print|separate dark and light areas|a repeated pattern of narrow marks
a doodle|let a looping line lead the way|a tiny hidden face
a stage set|separate foreground and background|a pool of coloured light
a miniature|make a simple base for the scene|one tiny object for scale
`);
  for(const [style,tip,accent] of styles)for(const [p,l,r,d] of places){
    yield card('How would you depict '+p+' using '+style+'?',[
      'Show me how to illustrate '+p+' with '+style,'Give me an idea for '+p+' in '+style,
      'Can you imagine '+p+' in '+style+'?','Art ideas for '+p+' using '+style
    ],'For '+p+', '+tip+'. Draw attention to '+d+' with '+accent+'.',
    ['Another composition','What would you like at the centre of your picture?',[
      [cap(l),'Put '+l+' just off centre. Keep the opposite side of the scene quieter.'],
      [cap(r),'Start with '+r+' in the foreground. Let the other shapes lead away from it.']
    ]],['A title','Try '+quote(cap(p)+' — '+cap(d))+'.']);
  }


  const people = rows(`
mother|Mum|a little thing she taught you
father|Dad|a moment he made time for you
sister|Sis|a memory you both find funny
brother|my brother|an adventure you shared
grandmother|Grandma|a story she likes to tell
grandfather|Grandpa|a favourite saying of his
aunt|my aunt|a visit you remember
uncle|my uncle|an occasion he made you smile
cousin|my cousin|a family gathering you enjoyed
daughter|my daughter|a small achievement you noticed
son|my son|a day you spent together
partner|my love|a familiar ritual you share
wife|my wonderful wife|a favourite moment with her
husband|my wonderful husband|something he does that makes you happy
friend|my friend|the day you first met
best friend|my best friend|a joke only you two understand
neighbour|my neighbour|a little kindness you noticed
colleague|my colleague|a project you worked on together
teacher|my teacher|a lesson that stayed with you
mentor|my mentor|a piece of advice you still use
teammate|my teammate|a challenge you faced together
classmate|my classmate|a funny moment in class
roommate|my roommate|a memory of your shared home
pen pal|my pen pal|a detail from their last letter
coach|Coach|a time their encouragement helped
`);
  const notes=rows(`
birthday|Happy birthday! I hope you get to spend today doing something you love.|What would make today feel special?
thank-you|Thank you for what you did. It meant a great deal to me.|I wanted you to know how much I appreciated it.
good luck|I’ll be thinking of you and cheering you on.|I’d love to hear how it goes.
congratulations|What wonderful news! I'm so pleased for you.|I hope you have time to celebrate.
farewell|I’ll miss seeing you. Wishing you good things in the days ahead.|I hope our paths cross again soon.
welcome home|Welcome home! It’s lovely to have you back.|What did you miss most while you were away?
good morning|Good morning! I hope today starts gently for you.|What are you looking forward to?
good night|Sleep well. I hope tomorrow brings a pleasant surprise.|Sending one last good thought before the day ends.
new year|Happy new year! Here’s to more moments together.|Is there something you'd like to try this year?
holiday|Warm wishes for the holidays. I hope you get a little time to yourself.|What tradition are you looking forward to?
apology|I’m sorry for what I did. I want to understand how it affected you.|If you're open to talking, I'll listen.
thinking of you|You came to mind today and I wanted to say hello.|How have things been lately?
encouragement|I know this matters to you. I’m rooting for you, one step at a time.|Is there anything I can take off your plate?
invitation|It would be lovely to spend some time together.|Would you be free for a chat this weekend?
appreciation|I’m grateful to have you in my life.|There’s something I’ve been meaning to thank you for.
safe travels|Wishing you a smooth journey and a happy arrival.|I hope you come back with some lovely stories.
`);
  for(const [occasion,line,end] of notes)for(const [person,name,personal] of people){
    const salutation=name.startsWith('my ')?'Dear '+name.slice(3):'Dear '+name;
    const article = /^[aeiou]/.test(occasion) ? 'an ' : 'a ';
    yield card('Help me write '+article+occasion+' message for my '+person+'.',[
      'Write my '+person+' '+article+occasion+' note','Give me '+article+occasion+' greeting for my '+person,
      'What can I put in '+article+occasion+' card for my '+person+'?',cap(article)+occasion+' wish for my '+person
    ],quote(salutation+', '+line+' '+end),
    ['Personalise it',occasion==='apology' ? 'Name exactly what happened and how you plan to make it right with your '+person+'.' : 'For your '+person+', consider adding a line about '+personal+'.',[
      ['How should I sign off?',person==='colleague'||person==='teacher'||person==='mentor'?'“With warm regards” and your name would work.':'You can simply sign your name, or use a nickname your '+person+' recognises.'],
      ['Make it informal','Use the name you normally call your '+person+' and read the message aloud. Leave out anything you wouldn’t say in person.']
    ]],['Make it shorter',quote(salutation+', '+line)]);
  }
};

