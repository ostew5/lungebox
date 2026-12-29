'use strict';
/* Made by art/foods/build.py. Don't edit it here. Everyday foods per 100 g, from the USDA National Nutrient Database, SR28 (public domain).
   name|USDA food number, blank for a dish worked out from ingredients|kcal|protein|carbs|fat|fibre|sugar|saturated fat|sodium mg|portions|other words */
const FOOD_ROWS = `
Egg, raw|1123|143|12.6|0.7|9.5|0|0.4|3.1|142|egg=50;large egg=60|eggs chook
Egg, boiled|1129|155|12.6|1.1|10.6|0|1.1|3.3|124|egg=50;large egg=60|eggs hard soft
Egg, fried|1128|196|13.6|0.8|14.8|0|0.4|4.3|207|egg=46;2 eggs=92|eggs
Egg, scrambled|1132|149|10|1.6|11|0|1.4|3.3|145|egg=61;2 eggs=122|eggs
Egg, poached|1131|143|12.5|0.7|9.5|0|0.4|3.1|297|egg=50;2 eggs=100|eggs
Omelette, plain|1130|154|10.6|0.6|11.7|0|0.3|3.3|155|2 egg omelette=120|omelet eggs
Egg white|1124|52|10.9|0.7|0.2|0|0.7|0|166|white=33;cup=243|eggs whites
Egg yolk|1125|322|15.9|3.6|26.5|0|0.6|9.6|48|yolk=17|
Milk, full cream|1077|61|3.1|4.8|3.2|0|4.8|1.9|43|cup=258;glass=300;dash=30|whole milk
Milk, reduced fat (2%)|1079|50|3.3|4.8|2|0|4.8|1.3|47|cup=258;glass=300;dash=30|lite light
Milk, low fat (1%)|1082|42|3.4|5|1|0|5|0.6|44|cup=258;glass=300;dash=30|lite light
Milk, skim|1085|34|3.4|5|0.1|0|5|0.1|42|cup=258;glass=300;dash=30|no fat
Milk, chocolate|1102|83|3.2|10.3|3.4|0.8|9.5|2.1|60|carton=312;cup=264|flavoured
Milk, powder full cream|1212|496|26.3|38.4|26.7|0|38.4|16.7|371|tbsp=10;cup=128|dried
Milk, powder skim|1091|362|36.2|52|0.8|0|52|0.5|535|tbsp=8;cup=68|dried
Milk, condensed sweetened|1095|321|7.9|54.4|8.7|0|54.4|5.5|127|tbsp=25;cup=306|
Milk, evaporated|1214|135|6.8|10|7.6|0|10|4.6|106|cup=270;tbsp=21|
Buttermilk|1088|40|3.3|4.8|0.9|0|4.8|0.5|190|cup=258|
Goat milk|1106|69|3.6|4.5|4.1|0|4.5|2.7|50|cup=258|goats
Soy milk|16120|54|3.3|6.3|1.8|0.6|4|0.2|51|cup=256;glass=300|soya
Almond milk|14091|15|0.6|0.6|1.1|0|0|0|71|cup=256;glass=300|
Rice milk|14639|47|0.3|9.2|1|0.3|5.3|0|39|cup=256;glass=300|
Coconut milk, canned|12118|197|2|2.8|21.3|||18.9|13|half cup=120;can=400;tbsp=20|cream curry
Coconut water|12119|19|0.7|3.7|0.2|1.1|2.6|0.2|105|cup=250|
Cream, thickened|1053|340|2.8|2.7|36.1|0|2.7|23|27|tbsp=20;cup=250|pure whipping
Cream, light|1050|191|3|2.8|19.1|0|2.8|10.2|72|tbsp=20;cup=250|pouring coffee
Sour cream|1056|198|2.4|4.6|19.4|0|3.4|10.1|31|tbsp=24;cup=240|
Sour cream, light|1055|135|2.9|4.3|12|0|0.2|7.5|89|tbsp=24;cup=240|lite
Whipped cream, canned|1054|257|3.2|12.5|22.2|0|8|13.8|8|serve=15|squirty
Yoghurt, plain|1116|61|3.5|4.7|3.2|0|4.7|2.1|46|tub=170;cup=250;tbsp=20|yogurt
Yoghurt, plain low fat|1117|63|5.2|7|1.6|0|7|1|70|tub=170;cup=250|yogurt lite
Yoghurt, Greek full fat|1293|97|9|4|5|0|4|2.4|35|tub=170;cup=260;tbsp=20|yogurt natural
Yoghurt, Greek low fat|1287|73|9.9|3.9|1.9|0|3.6|1.2|34|tub=170;cup=260|yogurt
Yoghurt, Greek no fat|1256|59|10.2|3.6|0.4|0|3.2|0.1|36|tub=170;cup=260|yogurt skyr high protein
Yoghurt, fruit|1121|102|4.4|19.1|1.1|0|19.1|0.7|58|tub=170;cup=250|yogurt flavoured
Yoghurt, vanilla|1119|85|4.9|13.8|1.2|0|13.8|0.8|66|tub=170;cup=250|yogurt
Cheese, cheddar|1009|404|22.9|3.1|33.3|0|0.5|18.9|653|slice=21;30 g piece=30;cup grated=113|tasty block
Cheese, cheddar reduced fat|1260|309|27.4|4.1|20.4|0|0.3|12.6|628|slice=21;cup grated=113|light tasty
Cheese, processed slice|1042|366|18.1|4.8|30.7|0|2.3|18.1|1671|slice=21|singles burger
Cheese, mozzarella|1026|300|22.2|2.2|22.4|0|1|13.2|627|30 g=30;cup grated=112|pizza
Cheese, parmesan|1032|420|28.4|13.9|27.8|0|0.1|15.4|1804|tbsp=7;quarter cup=25|
Cheese, fetta|1019|264|14.2|4.1|21.3|0|4.1|14.9|917|30 g=30;cup crumbled=150|feta
Cheese, ricotta|1036|174|11.3|3|13|0|0.3|8.3|84|half cup=124;tbsp=25|
Cheese, cottage|1012|98|11.1|3.4|4.3|0|2.7|1.7|364|half cup=105;cup=225|
Cheese, cottage low fat|1015|81|10.4|4.8|2.3|0|4|1.2|308|half cup=113;cup=226|
Cream cheese|1017|350|6.2|5.5|34.4|0|3.8|20.2|314|tbsp=20;30 g=30|philadelphia philly
Cheese, brie|1006|334|20.8|0.5|27.7|0|0.5|17.4|629|30 g=30|
Cheese, camembert|1007|300|19.8|0.5|24.3|0|0.5|15.3|842|30 g=30|
Cheese, blue|1004|353|21.4|2.3|28.7|0|0.5|18.7|1146|30 g=30|
Cheese, swiss|1040|393|27|1.4|31|0|0|18.2|187|slice=21;30 g=30|
Cheese, goat soft|1159|264|18.5|0|21.1|0|0|14.6|459|30 g=30|chevre
Butter|1001|717|0.8|0.1|81.1|0|0.1|51.4|643|tsp=5;tbsp=19;pat=5|salted
Butter, unsalted|1145|717|0.8|0.1|81.1|0|0.1|50.5|11|tsp=5;tbsp=19|
Margarine|4692|713|0.2|0.8|80.2|0|0|14.2|657|tsp=5;tbsp=19|spread marg
Margarine, reduced fat|4613|533|0.2|0.9|59.8|0|0|12.1|615|tsp=5;tbsp=19|light spread
Olive oil|4053|884|0|0|100|0|0|13.8|2|tsp=4.6;tbsp=18.4|extra virgin evoo
Vegetable oil|4044|884|0|0|100|0|0|15.7|0|tsp=4.6;tbsp=18.4|cooking
Canola oil|4582|884|0|0|100|0|0|7.4|0|tsp=4.6;tbsp=18.4|cooking rapeseed
Sunflower oil|4506|884|0|0|100|0|0|10.3|0|tsp=4.6;tbsp=18.4|
Coconut oil|4047|892|0|0|99.1|0|0|82.5|0|tsp=4.6;tbsp=18.4|
Sesame oil|4058|884|0|0|100|0|0|14.2|0|tsp=4.6;tbsp=18.4|
Peanut oil|4042|884|0|0|100|0|0|16.9|0|tsp=4.6;tbsp=18.4|
Ghee|1003|876|0.3|0|99.5|0|0|61.9|2|tsp=4.6;tbsp=18.4|clarified butter
Lard or dripping|4002|902|0|0|100|0|0|39.2|0|tbsp=18|
Mayonnaise|4025|680|1|0.6|74.8|0|0.6|11.7|635|tsp=5;tbsp=20|mayo whole egg
Mayonnaise, light|4641|238|0.4|9.2|22.2|0|3.6|3.4|827|tbsp=20|mayo lite
French dressing|4120|457|0.8|15.6|44.8|0|15.6|5.6|836|tbsp=20|
Italian dressing|4114|240|0.4|12.1|21.1|0|10.8|2.9|993|tbsp=20|
Caesar dressing|43015|542|2.2|3.3|57.9|0.5|2.8|8.8|1209|tbsp=20|
Ranch dressing|4639|430|1.3|5.9|44.5|0|4.7|7|901|tbsp=20|
Balsamic vinegar|2069|88|0.5|17|0||14.9|0|23|tbsp=20|
Vinegar|2053|18|0|0|0|0|0|0|2|tbsp=20|white
Chicken breast, raw|5062|120|22.5|0|2.6|0|0|0.6|45|small breast=150;breast=200;100 g=100|fillet chook
Chicken breast, cooked|5064|165|31|0|3.6|0|0|1|74|small breast=120;breast=170;cup chopped=140|grilled baked fillet chook
Chicken breast, fried|5063|187|33.4|0.5|4.7|0|0|1.3|79|breast=170|pan fried chook
Chicken breast with skin, roasted|5060|197|29.8|0|7.8|0|0|2.2|71|half breast=195|chook
Chicken thigh, raw|5096|121|19.7|0|4.1|0|0|1.1|95|thigh=115|fillet chook
Chicken thigh, cooked|5098|179|24.8|0|8.2|0|0|2.3|106|thigh=85;2 thighs=170|grilled fillet chook
Chicken thigh with skin, roasted|5094|232|23.3|0|14.7|0|0|4.1|102|thigh=115|chook
Chicken drumstick, roasted|5069|191|23.4|0|10.2|0|0|2.7|123|drumstick=75;2 drumsticks=150|leg chook
Chicken wing, roasted|5103|254|23.8|0|16.9|0|0|5|98|wing=35;6 wings=210|chook
Roast chicken, meat and skin|5009|239|27.3|0|13.6|0|0|3.8|82|quarter chicken=200;cup=140|bbq rotisserie charcoal chook
Chicken mince, cooked|5333|189|23.3|0|10.9|0|0|3.1|75|half cup=100;cup=200|minced ground
Chicken, canned|5277|165|21.8|0|8|0|0|2.2|503|small can=95|tinned chook
Chicken liver, cooked|5028|167|24.5|0.9|6.5|0|0|2.1|76|liver=45|
Turkey breast, roasted|5220|147|30.1|0|2.1|0|0|0.6|99|100 g=100;slice=30|
Turkey mince, cooked|5306|203|27.4|0|10.4|0|0|2.7|78|half cup=100;patty=85|
Turkey, sliced deli|7081|100|16.3|2.3|2.4|0|2.3|0.3|922|slice=20;3 slices=60|lunch meat
Duck, roasted|5142|201|23.5|0|11.2|0|0|4|65|100 g=100|
Beef mince regular, raw|23572|254|17.2|0|20|0|0|7.6|66|100 g=100;500 g pack=500|ground hamburger
Beef mince regular, cooked|23575|272|27|0|17.4|0|0|6.5|91|half cup=90;cup=180|ground
Beef mince lean, raw|23562|176|20|0|10|0|0|3.9|66|100 g=100;500 g pack=500|ground premium heart smart
Beef mince lean, cooked|23565|230|28.4|0|12|0|0|4.7|87|half cup=90;cup=180|ground premium
Beef mince extra lean, raw|23557|137|21.4|0|5|0|0|2.2|66|100 g=100;500 g pack=500|ground premium
Beef mince extra lean, cooked|23560|193|29.2|0|7.6|0|0|3.3|85|half cup=90;cup=180|ground
Beef patty, cooked|23574|246|24|0|15.9|0|0|6|83|patty=85;2 patties=170|burger rissole
Rump steak, cooked|13932|257|26.8|0|15.8|0|0|6.2|54|small steak=150;steak=220|sirloin beef grilled
Rump steak, raw|13931|214|19.9|0|14.3|0|0|5.8|51|steak=250;100 g=100|sirloin beef
Lean steak, cooked|23629|187|29.5|0|6.7|0|0|2.6|61|steak=200;100 g=100|beef trimmed
Scotch fillet, cooked|13096|265|26.6|0|16.8|0|0|6.5|53|steak=220;100 g=100|ribeye rib eye steak
Eye fillet, cooked|13921|273|26.4|0|17.8|0|0|7|52|steak=180;100 g=100|tenderloin filet mignon
Porterhouse steak, cooked|13912|278|26.2|0|18.4|0|0|7.3|52|steak=220;100 g=100|sirloin new york strip
T-bone steak, cooked|13908|294|24.2|0|21.1|0|0|8.7|63|steak=280;100 g=100|
Beef roast, cooked|13880|212|28.5|0|10.1|0|0|3.8|37|slice=60;100 g=100|
Beef brisket, cooked|13804|331|25.9|0|24.5|0|0|9.4|64|100 g=100|slow cooked
Beef stewing steak, cooked|13812|309|30.2|0|19.9|0|0|7.9|49|100 g=100;cup=140|chuck casserole gravy
Beef ribs, cooked|13829|365|22.6|0|29.8|0|0|12|64|100 g=100|
Corned beef|13347|251|18.2|0.5|19|0|0|6.3|973|slice=40;100 g=100|silverside
Liver, beef, cooked|13327|175|26.5|5.2|4.7|0|0|2.5|77|slice=80|
Lamb chop, cooked|17024|316|25.2|0|23.1|0|0|9.8|77|chop=65;2 chops=130|loin
Lamb cutlet, cooked|17030|361|22.1|0|29.6|0|0|12.7|76|cutlet=50;3 cutlets=150|rack
Lamb roast, cooked|17014|191|28.3|0|7.7|0|0|2.8|68|slice=40;100 g=100|leg
Lamb mince, cooked|17225|283|24.8|0|19.6|0|0|8.1|81|half cup=100|ground
Lamb shank, cooked|17229|243|28.4|0|13.5|0|0|5.6|72|shank=200|
Veal schnitzel, cooked|17096|238|27.3|9.9|9.2|0.3|0.6|3.1|454|schnitzel=150|crumbed
Pork chop, cooked|10046|222|24.4|0|13|0|0|4.5|55|chop=110|
Pork loin, roasted|10027|209|28.6|0|9.6|0|0|3.5|58|slice=40;100 g=100|lean
Pork roast with fat, cooked|10071|292|23.3|0|21.4|0|0|7.9|68|100 g=100|crackling shoulder pulled
Pork belly, raw|10005|518|9.3|0|53|0|0|19.3|32|100 g=100|
Pork mince, cooked|10220|297|25.7|0|20.8|0|0|7.7|73|half cup=100|ground
Pork ribs, cooked|10089|397|29.1|0|30.3|0|0|11.1|93|rib=50;100 g=100|spare
Bacon, raw|10123|417|12.6|1.3|39.7|0|1|13.3|662|rasher=30|short cut
Bacon, cooked|10862|468|33.9|1.7|35.1|0|0|12|1684|rasher=12;2 rashers=24|fried
Short bacon, grilled|10998|146|28.3|1.8|2.8|0|1.2|1|993|rasher=28;2 rashers=56|back bacon eye
Ham|7029|163|16.6|3.8|8.6|1.3|0|2.9|1143|slice=20;3 slices=60|deli leg
Ham, lean|42128|124|19.6|2.9|3.8|0|0|1.1|1038|slice=20;3 slices=60|deli
Salami|7072|378|21.1|0.7|31.6|0|0.3|11.4|1756|slice=10;4 slices=40|
Pepperoni|7057|504|19.2|1.2|46.3|0|0|17.7|1582|slice=6;10 slices=60|
Devon or luncheon meat|7008|308|15.2|5.5|24.6|0|4.4|9.3|960|slice=25|fritz polony strasburg
Chorizo|7019|455|24.1|1.9|38.3|0|0|14.4|1235|link=60;100 g=100|
Sausage, beef, cooked|7954|405|15.5|0|37.6|0|0|15.1|822|sausage=70;2 sausages=140|snag banger bbq
Sausage, pork, cooked|7064|325|18.5|1.4|27.2|0|1.1|8.8|814|thin sausage=45;sausage=70;2 sausages=140|snag banger
Frankfurt|7022|316|11.2|3.4|28.3|0|1.3|11|992|frankfurt=50|hot dog
Venison, cooked|17165|158|30.2|0|3.2|0|0|1.2|54|100 g=100|roo kangaroo game
Rabbit, cooked|17178|197|29.1|0|8.1|0|0|2.4|47|100 g=100|
Salmon, raw|15236|208|20.4|0|13.4|0|0|3|59|fillet=150;100 g=100|
Salmon, cooked|15237|206|22.1|0|12.3|0|0|2.4|61|fillet=125;large fillet=180|grilled baked
Smoked salmon|15077|117|18.3|0|4.3|0|0|0.9|672|slice=25;50 g=50|
Salmon, canned|15260|138|23.1|0|5|0|0|0.9|381|small can=75;can=150|tinned
Tuna in water|15121|86|19.4|0|1|0|0|0.2|247|small can=70;can=125;185 g can=140|tinned springwater brine
Tuna in oil|15119|198|29.1|0|8.2|0|0|1.5|416|small can=70;can=125|tinned
Tuna steak, cooked|15221|130|29.1|0|0.6|0|0|0.2|54|steak=150|
Sardines, canned|15088|208|24.6|0|11.4|0|0|1.5|307|can=90;sardine=12|tinned
Barramundi, cooked|15092|124|23.6|0|2.6|0|0|0.7|87|fillet=150|barra sea bass
Snapper, cooked|15102|128|26.3|0|1.7|0|0|0.4|57|fillet=170|
White fish, cooked|15192|85|18.7|0|0.5|0|0|0.1|372|fillet=150|hoki cod basa flathead whiting
White fish, raw|15268|72|17.5|0|0.2|0|0|0|109|fillet=180|hoki cod
Basa, cooked|15235|144|18.4|0|7.2|0|0|1.6|119|fillet=140|dory catfish
Trout, cooked|15241|168|23.8|0|7.4|0|0|1.7|61|fillet=125|
Mackerel, cooked|15047|262|23.9|0|17.8|0|0|4.2|83|fillet=100|
Anchovies|15002|210|28.9|0|9.7|0|0|2.2|3668|fillet=4;can=45|
Fish fingers|15027|277|11|21.7|16.2|1.5|1.6|3.7|402|finger=28;4 fingers=112|sticks
Fish, battered or crumbed fried|36033|219|13.5|16.9|10.8|0.9|0.5|1.9|561|piece=120|
Prawns, cooked|15271|99|24|0.2|0.3|0|0|0.1|111|prawn=10;6 prawns=60;cup=145|shrimp
Prawns, raw|15270|85|20.1|0|0.5|0|0|0.1|119|prawn=14;100 g=100|shrimp green
Crab, cooked|15140|83|17.9|0|0.7|0|0|0.2|395|cup=135;100 g=100|
Crab sticks|15138|95|7.6|15|0.5|0.5|6.2|0.2|529|stick=20;3 sticks=60|seafood extender surimi
Lobster, cooked|15148|89|19|0|0.9|0|0|0.2|486|tail=150|crayfish
Mussels, cooked|15165|172|23.8|7.4|4.5|0||0.8|369|mussel=10;cup=150|
Oysters, raw|15171|81|9.4|5|2.3|0||0.5|106|oyster=20;6 oysters=120|
Scallops, cooked|90240|111|20.5|5.4|0.8|0|0|0.2|667|scallop=20;5 scallops=100|
Squid, fried|15176|175|17.9|7.8|7.5|0||1.9|306|cup=150;100 g=100|calamari
Squid, raw|15175|92|15.6|3.1|1.4|0|0|0.4|44|100 g=100|calamari
Tofu, firm|16426|144|17.3|2.8|8.7|2.3||1.3|14|100 g=100;half block=150|bean curd
Tofu, soft|16127|61|7.2|1.2|3.7|0.2|0.7|0.5|8|100 g=100;cup=248|silken bean curd
Tempeh|16114|192|20.3|7.6|10.8|||2.5|9|100 g=100|
White bread|18069|266|8.8|49.4|3.3|2.7|5.7|0.7|490|slice=35;2 slices=70;thick slice=45|toast sandwich
White toast|18070|290|9|54.5|4|2.9|6.2|0.8|537|slice=33;2 slices=66|bread
Wholemeal bread|18075|252|12.4|42.7|3.5|6|4.3|0.7|455|slice=38;2 slices=76|brown toast wholewheat
Multigrain bread|28397|265|13.4|43.3|4.2|7.4|6.4|0.9|381|slice=40;2 slices=80|seeded grain toast
Rye bread|18060|259|8.5|48.3|3.3|5.8|3.9|0.6|603|slice=40;2 slices=80|
Sourdough bread|18029|272|10.8|51.9|2.4|2.2|4.6|0.5|602|slice=50;2 slices=100|vienna french stick baguette toast
Raisin toast|18048|297|8.6|56.9|4.8|4.7|6.2|1.2|377|slice=30;2 slices=60|fruit bread
Bread roll, white|18342|310|10.9|52|6.5|2|5.5|1.4|467|roll=60;small roll=35|bun dinner
Bread roll, wholemeal|18348|266|8.7|51.1|4.7|7.5|8.5|0.8|521|roll=60|bun
Hamburger bun|18350|279|9.8|50.1|3.9|1.8|7.3|0.8|494|bun=60|hot dog roll
Turkish or Italian bread|18033|271|8.8|50.1|3.5|3.2|3.2|0|550|slice=50;roll=110|focaccia ciabatta
Pita bread|18041|275|9.1|55.7|1.2|2.2|1.3|0.2|536|large pocket=60;small=30|lebanese flatbread
Flatbread wrap|18364|306|8.2|49.4|8|3.5|3.7|2.9|736|wrap=64;large wrap=75|tortilla mountain bread
Corn tortilla|18363|218|5.7|44.6|2.9|6.3|0.9|0.5|45|tortilla=26;2=52|
Naan|28307|291|9.6|50.4|5.7|2.2|3.5|1.4|465|piece=90|indian
Roti or chapati|28306|297|11.2|46.4|7.5|4.9|2.7|2|409|piece=45|indian
Paratha|28286|326|6.4|45.4|13.2|9.6|4.2|5.8|452|piece=80|indian roti
Bagel|18001|264|10.6|52.4|1.3|1.6|8.4|0.4|422|bagel=100|
Croissant|18239|406|8.2|45.8|21|2.6|11.3|11.7|467|croissant=57;large=80|
English muffin|18258|227|8.9|44.2|1.7|3.5|3.5|0.7|425|muffin=57|
Pancake|18293|227|6.4|28.3|9.7|||2.1|439|pancake=38;3=115|pikelet
Waffle|18367|291|7.9|32.9|14.1|||2.9|511|waffle=75|
Muffin, blueberry|18274|375|4.5|53|16.1|1.1|31.5|2.8|336|muffin=110;mini=30|cake
Muffin, chocolate|18277|313|4.6|53.3|9.5|1.8|4.8|1.4|417|muffin=110|
Scone|18016|353|7|44.6|16.3|1.5|2.2|4.3|580|scone=60|damper
Banana bread|18019|326|4.3|54.6|10.5|1.1||2.2|302|slice=80|cake
Garlic bread|18963|350|8.4|41.7|16.6|2.5|3.7|5.3|544|slice=30;3 slices=90|
Croutons|18243|465|10.8|63.5|18.3|5|4.4|5.2|1089|handful=15|
Breadcrumbs|18079|395|13.3|72|5.3|4.5|6.2|1.2|732|cup=108;tbsp=10|
Cracker, water|18229|510|6.6|61.3|26.4|2.3|8.2|5.6|726|4 crackers=14|savoury biscuits jatz ritz
Cracker, wholegrain|18235|427|10.6|69.5|14.1|10.3|1.2|2.1|704|4 crackers=18|vita-weat
Crispbread, rye|18226|334|9.6|80.4|0.9|22.9|1|0.1|557|2 slices=22|ryvita
Rice crackers|19051|387|8.2|81.5|2.8|4.2|0.9|0.6|326|10 crackers=18|sakata
Rice cakes|19816|387|8.2|81.5|2.8|4.2|0.9|0.6|26|cake=9;2=18|corn thins
Saltine crackers|18228|418|9.5|74|8.6|2.8|1.3|1.7|941|5 crackers=15|salada
Sweet biscuit, plain|18155|467|6.1|68.9|18.8|0.8|20.2|11.1|282|2 biscuits=20|cookie
Chocolate chip biscuit|18159|492|5.1|65.4|24.7|2|32.9|8.1|311|biscuit=16;2=32|cookie
Cream-filled biscuit|18166|464|5.2|71|19.1|2.9|40.7|5.6|388|biscuit=12;2=24|cookie oreo
Shortbread|18192|514|5.4|63.8|26.2|1.3|21.6|8.1|353|finger=16;2=32|
Oat biscuit|18178|450|6.2|68.7|18.1|2.8|24.7|4.5|383|biscuit=20;2=40|anzac cookie
Chocolate cake|18101|371|5.3|53.4|15.1|1.6||5.4|315|slice=95|
Sponge cake|18133|290|5.4|61|2.7|0.5|36.7|0.8|623|slice=60|
Fruit cake|18110|324|2.9|61.6|9.1|3.7|27.4|1|101|slice=60|christmas
Carrot cake|18092|415|5.1|79.2|9.8|||1.5|567|slice=90|
Cheesecake|18147|321|5.5|25.5|22.5|0.4|21.8|9.9|438|slice=110|
Cupcake with icing|18127|399|3.6|60.3|15.9|3.2|37.8|4.9|332|cupcake=60|
Doughnut, glazed|18255|421|6.1|47.9|22.7|2.1|22.8|9.5|316|doughnut=65|donut
Doughnut, cinnamon|18250|426|5.2|50.8|22.9|1.5||5.9|402|doughnut=50|donut
Danish pastry|18246|371|5.4|47.8|18.5|1.9|27.5|4.9|445|pastry=90|
Apple pie|18301|237|1.9|34|11|1.6|15.7|3.8|201|slice=125|
Brownie|18151|405|4.8|63.9|16.3|2.1|36.6|4.2|286|piece=55|slice
Puff pastry, baked|18211|558|7.4|45.7|38.5|1.5|0.8|5.5|253|sheet=170;100 g=100|
Shortcrust pastry, baked|18335|508|6.5|56.2|28.6|3.3|4.2|9.3|467|100 g=100|
Rolled oats, dry|20038|389|16.9|66.3|6.9|10.6||1.2|2|half cup=45;cup=90|porridge oatmeal quick
Porridge, made with water|8121|71|2.5|12|1.5|1.7|0.3|0.3|4|bowl=260;cup=250|oatmeal
Cornflakes|8020|357|7.5|84.1|0.4|3.3|9.5|0.1|729|cup=30;bowl=45|corn flakes cereal
Rice bubbles|8065|381|6.8|85|2|0.4|9.9|0.5|527|cup=28;bowl=42|puffed rice krispies cereal
Bran flakes|8029|328|9.9|80.5|2.1|18.3|18.6|0.4|540|cup=40|sultana cereal
Bran cereal, high fibre|8001|259|13.1|74.2|4.9|29.3|15.7|1.1|258|half cup=40|all-bran
Sultana bran|8060|318|7.7|77.3|2.7|11.4|31.3|0.5|356|cup=55|cereal fruit
Muesli, toasted|8037|489|13.7|53.9|24.3|8.9|19.8|4|26|half cup=55;cup=110|granola
Muesli, natural|8286|355|8.6|74.9|5.4|7.7|25.1|0.6|239|half cup=45;cup=90|cereal bircher
Puffed wheat|8157|364|14.7|79.6|1.2|4.4||0.2|4|cup=12|
Chocolate cereal|8014|389|4.6|87.9|2.7|1.4|38.6|2.1|424|cup=40|coco pops
Honey oat cereal|8013|376|12.1|73.2|6.7|9.4|4.4|1.5|497|cup=28|cheerios loops
Wheat bran|20077|216|15.6|64.5|4.2|42.8|0.4|0.6|2|tbsp=5;quarter cup=15|
Wheat germ|20078|360|23.1|51.8|9.7|13.2||1.7|12|tbsp=8|
White rice, cooked|20045|130|2.7|28.2|0.3|0.4|0.1|0.1|1|cup=165;half cup=80|steamed jasmine
White rice, raw|20044|365|7.1|80|0.7|1.3|0.1|0.2|5|quarter cup=50;cup=200|uncooked
Brown rice, cooked|20037|123|2.7|25.6|1|1.6|0.2|0.3|4|cup=200;half cup=100|
Basmati rice, cooked|20047|123|2.9|26.1|0.4|0.9|0.1|0.1|2|cup=170|
Sushi rice, cooked|20453|130|2.4|28.7|0.2|||0.1|0|cup=190|sticky short grain
Wild rice, cooked|20089|101|4|21.3|0.3|1.8|0.7|0|3|cup=165|
Pasta, cooked|20121|158|5.8|30.9|0.9|1.8|0.6|0.2|1|cup=140;bowl=220|spaghetti penne fettuccine macaroni
Pasta, dry|20120|371|13|74.7|1.5|3.2|2.7|0.3|6|serve=80;100 g=100|spaghetti uncooked
Wholemeal pasta, cooked|20125|149|6|30.1|1.7|3.9|0.8|0.2|4|cup=140;bowl=220|spaghetti wholewheat
Egg noodles, cooked|20110|138|4.5|25.2|2.1|1.2|0.4|0.4|5|cup=160|
Rice noodles, cooked|20134|108|1.8|24|0.2|1|0|0|19|cup=175|vermicelli pad
Instant noodles, dry|6583|440|10.2|60.3|17.6|2.9|2|8.1|1855|packet=85|2 minute ramen maggi
Udon or soba noodles, cooked|20115|99|5.1|21.4|0.1|||0|60|cup=115|
Couscous, cooked|20029|112|3.8|23.2|0.2|1.4|0.1|0|5|cup=160|
Quinoa, cooked|20137|120|4.4|21.3|1.9|2.8|0.9|0.2|7|cup=185;half cup=90|
Quinoa, raw|20035|368|14.1|64.2|6.1|7||0.7|5|quarter cup=45|
Barley, cooked|20006|123|2.3|28.2|0.4|3.8|0.3|0.1|3|cup=155|
Bulgur, cooked|20013|83|3.1|18.6|0.2|4.5|0.1|0|5|cup=180|cracked wheat tabbouleh
Polenta, cooked|20022|370|7.1|79.5|1.8|3.9|1.6|0.2|7|quarter cup dry=40|dry polenta
Plain flour|20081|364|10.3|76.3|1|2.7|0.3|0.2|2|tbsp=12;cup=150|
Wholemeal flour|20080|340|13.2|72|2.5|10.7|0.4|0.4|2|tbsp=12;cup=150|
Cornflour|20027|381|0.3|91.3|0.1|0.9|0|0|9|tbsp=12|corn starch
Ravioli, cheese, cooked|20094|131|5.2|24.9|1.1|||0.1|6|cup=140|fresh
Apple|9003|52|0.3|13.8|0.2|2.4|10.4|0|1|medium=180;small=130|
Banana|9040|89|1.1|22.8|0.3|2.6|12.2|0.1|1|medium=120;small=90;large=150|
Orange|9200|47|0.9|11.8|0.1|2.4|9.3|0|0|orange=160|
Mandarin|9218|53|0.8|13.3|0.3|1.8|10.6|0|2|mandarin=90;2=180|tangerine
Pear|9252|57|0.4|15.2|0.1|3.1|9.8|0|1|medium=180|
Peach|9236|39|0.9|9.5|0.2|1.5|8.4|0|0|medium=150|
Nectarine|9191|44|1.1|10.6|0.3|1.7|7.9|0|0|medium=140|
Plum|9279|46|0.7|11.4|0.3|1.4|9.9|0|0|plum=70;2=140|
Apricot|9021|48|1.4|11.1|0.4|2|9.2|0|1|apricot=35;3=105|
Cherries|9070|63|1.1|16|0.2|2.1|12.8|0|0|cup=150;10=80|
Grapes|9132|69|0.7|18.1|0.2|0.9|15.5|0.1|2|cup=160;small bunch=100|
Strawberries|9316|32|0.7|7.7|0.3|2|4.9|0|1|cup=150;5=60;punnet=250|
Blueberries|9050|57|0.7|14.5|0.3|2.4|10|0|1|cup=148;punnet=125|
Raspberries|9302|52|1.2|11.9|0.7|6.5|4.4|0|1|cup=123;punnet=125|
Blackberries|9042|43|1.4|9.6|0.5|5.3|4.9|0|1|cup=144|
Kiwi fruit|9148|61|1.1|14.7|0.5|3|9|0|3|kiwi=75;2=150|
Mango|9176|60|0.8|15|0.4|1.6|13.7|0.1|1|mango=300;cup=165|
Pineapple|9266|50|0.5|13.1|0.1|1.4|9.8|0|1|cup=165;slice=85|
Watermelon|9326|30|0.6|7.5|0.1|0.4|6.2|0|1|cup=155;wedge=280|
Rockmelon|9181|34|0.8|8.2|0.2|0.9|7.9|0.1|16|cup=160;wedge=100|cantaloupe
Honeydew melon|9184|36|0.5|9.1|0.1|0.8|8.1|0|18|cup=170|
Papaya|9226|43|0.5|10.8|0.3|1.7|7.8|0.1|8|cup=145|pawpaw
Passionfruit|9232|51|0.4|13.6|0.1|0.2|13.4|0|6|fruit=18;3=54|
Lemon|9150|29|1.1|9.3|0.3|2.8|2.5|0|2|lemon=60|
Lime|9159|30|0.7|10.5|0.2|2.8|1.7|0|2|lime=45|
Grapefruit|9111|32|0.6|8.1|0.1|1.1|7|0|0|half=125|
Figs, fresh|9089|74|0.8|19.2|0.3|2.9|16.3|0.1|1|fig=50|
Pomegranate|9286|83|1.7|18.7|1.2|4|13.7|0.1|3|half cup=87|
Lychees|9164|66|0.8|16.5|0.4|1.3|15.2|0.1|1|10=100|
Custard apple|9086|101|1.7|25.2|0.6|2.4||0.2|4|100 g=100|
Avocado|9037|160|2|8.5|14.7|6.7|0.7|2.1|7|half=75;whole=150;quarter=38|avo
Sultanas|9297|302|3.4|79.5|0.5|4|59.2|0.2|12|small box=40;tbsp=14|raisins
Raisins|9298|299|3.1|79.2|0.5|3.7|59.2|0.1|11|small box=40;tbsp=14|
Dates|9087|282|2.5|75|0.4|8|63.4|0|2|date=8;5=40|
Dates, medjool|9421|277|1.8|75|0.1|6.7|66.5||1|date=24;3=72|
Dried apricots|9032|241|3.4|62.6|0.5|7.3|53.4|0|10|5=35;half cup=65|
Prunes|9291|240|2.2|63.9|0.4|7.1|38.1|0.1|2|3=30;half cup=85|
Dried figs|9094|249|3.3|63.9|0.9|9.8|47.9|0.1|10|2=40|
Dried cranberries|9079|308|0.2|82.8|1.1|5.3|72.6|0.1|5|small handful=30|craisins
Canned peaches in juice|9238|44|0.6|11.6|0|1.3|10.3|0|4|cup=250;half cup=125|tinned
Canned pineapple in juice|9354|60|0.5|15.6|0.1|1.3|14.3|0|1|cup=250;slice=50|tinned
Canned mixed fruit in juice|9097|46|0.5|11.9|0|1|10.9|0|4|cup=250;tub=125|tinned fruit salad
Canned pears in juice|9254|50|0.3|12.9|0.1|1.6|9.7|0|4|half cup=125|tinned
Stewed apple|9019|42|0.2|11.3|0.1|1.1|9.4|0|2|half cup=125|apple sauce puree
Olives|9193|115|0.8|6.3|10.7|3.2|0|1.4|735|5 olives=20|black
Green olives|9195|145|1|3.8|15.3|3.3|0.5|2|1556|5 olives=20|
Potato, raw|11352|77|2|17.5|0.1|2.1|0.8|0|6|medium=170|
Potato, boiled|11365|87|1.9|20.1|0.1|1.8|0.9|0|4|medium=150;cup=155|
Potato, baked|11674|93|2.5|21.1|0.1|2.2|1.2|0|10|medium=170;large=300|jacket
Mashed potato|11371|113|2|16.9|4.2|1.5|1.4|0.7|333|cup=210;half cup=105|mash
Roast potato|11403|158|2.8|25.6|5.5|2|0.4|0.8|324|piece=50;cup=150|
Sweet potato, raw|11507|86|1.6|20.1|0.1|3|4.2|0|55|medium=200|kumara
Sweet potato, baked|11508|90|2|20.7|0.1|3.3|6.5|0.1|36|medium=150;cup mashed=200|kumara roast
Pumpkin, raw|11422|26|1|6.5|0.1|0.5|2.8|0.1|1|cup cubed=116|butternut
Pumpkin, cooked|11423|20|0.7|4.9|0.1|1.1|2.1|0|1|cup=245;piece=80|roast
Butternut pumpkin, roasted|11486|40|0.9|10.5|0.1|3.2|2|0|4|cup=205|
Carrot, raw|11124|41|0.9|9.6|0.2|2.8|4.7|0|69|medium=70;cup grated=110|
Carrot, cooked|11125|35|0.8|8.2|0.2|3|3.5|0|58|cup=155|
Broccoli, raw|11090|34|2.8|6.6|0.4|2.6|1.7|0|33|cup=90|
Broccoli, cooked|11091|35|2.4|7.2|0.4|3.3|1.4|0.1|41|cup=155;3 florets=75|steamed
Cauliflower, raw|11135|25|1.9|5|0.3|2|1.9|0.1|30|cup=107|
Cauliflower, cooked|11136|23|1.8|4.1|0.5|2.3|2.1|0.1|15|cup=125|
Green beans, cooked|11053|35|1.9|7.9|0.3|3.2|3.6|0.1|1|cup=125|
Peas, cooked|11313|78|5.2|14.3|0.3|4.5|4.4|0|72|half cup=80;cup=160|frozen
Corn kernels, cooked|11179|81|2.5|19.3|0.7|2.4|3.1|0.1|1|half cup=82;cup=165|
Corn on the cob|11168|96|3.4|21|1.5|2.4|4.5|0.2|1|cob=100|
Corn, canned|11172|67|2.3|14.3|1.2|2|4.4|0.2|205|half cup=82;small can=125|tinned
Mixed vegetables, cooked|11584|65|2.9|13.1|0.1|4.4|3.1|0|35|cup=180|frozen veg
Spinach, raw|11457|23|2.9|3.6|0.4|2.2|0.4|0.1|79|cup=30;handful=30|
Spinach, cooked|11458|23|3|3.8|0.3|2.4|0.4|0|70|cup=180|
Silverbeet, cooked|11148|20|1.9|4.1|0.1|2.1|1.1|0|179|cup=175|chard
Kale, raw|11233|49|4.3|8.8|0.9|3.6|2.3|0.1|38|cup=20|
Lettuce, iceberg|11252|14|0.9|3|0.1|1.2|2|0|10|cup=57;leaf=15|salad
Lettuce, cos|11251|17|1.2|3.3|0.3|2.1|1.2|0|8|cup=47|romaine salad
Mixed salad leaves|11253|15|1.4|2.9|0.1|1.3|0.8|0|28|cup=36;handful=30|salad
Rocket|11959|25|2.6|3.6|0.7|1.6|2|0.1|27|cup=20|arugula
Tomato|11529|18|0.9|3.9|0.2|1.2|2.6|0|5|medium=120;slice=20|
Cherry tomatoes|11529|18|0.9|3.9|0.2|1.2|2.6|0|5|5=85;cup=150|
Tomatoes, canned|11531|16|0.8|3.5|0.2|1.9|2.5|0|115|can=400;cup=240|tinned diced
Tomato paste|11546|82|4.3|18.9|0.5|4.1|12.2|0.1|59|tbsp=20|
Cucumber|11205|15|0.7|3.6|0.1|0.5|1.7|0|2|cup=104;half=150|
Capsicum, red|11821|31|1|6|0.3|2.1|4.2|0|4|capsicum=150;half=75;cup=150|pepper bell
Capsicum, green|11333|20|0.9|4.6|0.2|1.7|2.4|0.1|3|capsicum=150;half=75|pepper bell
Onion|11282|40|1.1|9.3|0.1|1.7|4.2|0|4|medium=110;half=55|brown red
Onion, cooked|11283|44|1.4|10.2|0.2|1.4|4.7|0|3|cup=210|fried
Spring onion|11291|32|1.8|7.3|0.2|2.6|2.3|0|16|stalk=15;cup=100|shallot scallion
Garlic|11215|149|6.4|33.1|0.5|2.1|1|0.1|17|clove=3;3 cloves=9|
Ginger|11216|80|1.8|17.8|0.8|2|1.7|0.2|13|tsp=2;tbsp=6|
Mushrooms, raw|11260|22|3.1|3.3|0.3|1|2|0.1|5|cup=70;3=54|
Mushrooms, cooked|11261|28|2.2|5.3|0.5|2.2|2.3|0.1|2|cup=156|fried
Zucchini, raw|11477|17|1.2|3.1|0.3|1|2.5|0.1|8|medium=200|courgette
Zucchini, cooked|11478|15|1.1|2.7|0.4|1|1.7|0.1|3|cup=180|
Eggplant, cooked|11210|35|0.8|8.7|0.2|2.5|3.2|0|1|cup=99|aubergine
Cabbage, raw|11109|25|1.3|5.8|0.1|2.5|3.2|0|18|cup=90|slaw
Cabbage, cooked|11110|23|1.3|5.5|0.1|1.9|2.8|0|8|cup=150|
Red cabbage, raw|11112|31|1.4|7.4|0.2|2.1|3.8|0|27|cup=90|
Bok choy, cooked|11117|12|1.6|1.8|0.2|1|0.8|0|34|cup=170|asian greens
Brussels sprouts, cooked|11099|36|2.5|7.1|0.5|2.6|1.7|0.1|21|cup=155|
Asparagus, cooked|11012|22|2.4|4.1|0.2|2|1.3|0|14|5 spears=75|
Celery|11143|16|0.7|3|0.2|1.6|1.3|0|80|stalk=40;cup=100|
Beetroot, canned|11084|31|0.9|7.2|0.1|1.8|5.5|0|194|slice=25;3 slices=75|beets
Beetroot, cooked|11081|44|1.7|10|0.2|2|8|0|77|cup=170|beets
Leek, cooked|11247|31|0.8|7.6|0.2|1|2.1|0|10|leek=125|
Radish|11429|16|0.7|3.4|0.1|1.6|1.9|0|39|5=25|
Snow peas|11300|42|2.8|7.5|0.2|2.6|4|0|4|cup=65|sugar snap
Bean sprouts|11043|30|3|5.9|0.2|1.8|4.1|0|6|cup=104|
Parsnip, cooked|11299|71|1.3|17|0.3|3.6|4.8|0.1|10|cup=155|
Turnip or swede, cooked|11436|30|0.9|6.8|0.2|1.8|4|0|5|cup=170|
Fennel, raw|11957|31|1.2|7.3|0.2|3.1|3.9|0.1|52|cup=87|
Herbs, fresh parsley|11297|36|3|6.3|0.8|3.3|0.8|0.1|56|tbsp=4|
Coriander, fresh|11165|23|2.1|3.7|0.5|2.8|0.9|0|46|tbsp=1;cup=16|cilantro
Chilli, fresh|11819|40|1.9|8.8|0.4|1.5|5.3|0|9|chilli=15|
Jalapeno|11979|29|0.9|6.5|0.4|2.8|4.1|0.1|3|pepper=14|
Pickled gherkin|11937|12|0.5|2.4|0.3|1|1.1|0.1|809|gherkin=35;slice=8|pickle
Sun-dried tomatoes|11956|213|5.1|23.3|14.1|5.8||1.9|266|3 pieces=10;tbsp=7|
Coleslaw|21127|153|0.9|14.9|9.9|1.9|12.2|1.6|203|half cup=60;cup=120|salad
Potato salad|11414|143|2.7|11.2|8.2|1.3||1.4|529|half cup=125;cup=250|
Seaweed, nori|11446|35|5.8|5.1|0.3|0.3|0.5|0.1|48|sheet=3|
Edamame|11212|121|11.9|8.9|5.2|5.2|2.2|0.6|6|half cup=75|soy beans
Baked beans|16006|94|4.8|21.1|0.4|4.1|8|0.1|343|small can=130;half cup=130;cup=260|tinned
Kidney beans, canned|16145|124|8|21.5|1.1|5.5|3.8|0.2|231|half cup=90;can=240|tinned
Black beans, cooked|16015|132|8.9|23.7|0.5|8.7|0.3|0.1|1|half cup=90;cup=180|
White beans, cooked|16050|139|9.7|25.1|0.3|6.3|0.3|0.1|6|half cup=90|cannellini
Chickpeas, canned|16358|139|7|22.5|2.8|6.4|4|0.2|246|half cup=80;can=240|garbanzo tinned
Chickpeas, cooked|16057|164|8.9|27.4|2.6|7.6|4.8|0.3|7|half cup=82;cup=165|garbanzo
Lentils, cooked|16070|116|9|20.1|0.4|7.9|1.8|0.1|2|half cup=100;cup=200|dhal dal
Lentils, raw|16069|352|24.6|63.4|1.1|10.7|2|0.2|6|quarter cup=50|
Split peas, cooked|16086|118|8.3|21.1|0.4|8.3|2.9|0.1|2|cup=195|
Broad beans, cooked|16053|110|7.6|19.6|0.4|5.4|1.8|0.1|5|half cup=85|fava
Soybeans, cooked|16109|172|18.2|8.4|9|6|3|1.3|1|half cup=86|
Hummus|16158|166|7.9|14.3|9.6|6||1.4|379|tbsp=25;quarter cup=60|dip
Falafel|16138|333|13.3|31.8|17.8|||2.4|294|falafel=17;4 falafels=68|
Pinto beans, canned|16146|114|7|20.2|0.9|5.5|0.5|0.2|239|half cup=120|
Refried beans|16103|90|5|13.6|2|3.7|0.5|0.6|370|half cup=120|mexican
Vege burger patty|16147|177|15.7|14.3|6.3|4.9|1.1|1.4|569|patty=70|vegan plant
Vegan sausage|16107|255|20.3|8.1|18.2|2.8|0|2.9|888|link=45;2=90|vegetarian plant
Almonds|12061|579|21.1|21.6|49.9|12.5|4.3|3.8|1|handful=30;10 almonds=12|
Almonds, roasted|12063|598|21|21|52.5|10.9|4.9|4.1|3|handful=30|
Cashews, roasted salted|12585|574|15.3|32.7|46.4|3|5|9.2|640|handful=30;10 cashews=16|
Cashews, raw|12087|553|18.2|30.2|43.9|3.3|5.9|7.8|12|handful=30|
Walnuts|12155|654|15.2|13.7|65.2|6.7|2.6|6.1|2|handful=30;5 halves=10|
Pecans|12142|691|9.2|13.9|72|9.6|4|6.2|0|handful=30|
Macadamias|12131|718|7.9|13.8|75.8|8.6|4.6|12.1|5|handful=30|
Pistachios|12151|560|20.2|27.2|45.3|10.6|7.7|5.9|1|handful=30|
Hazelnuts|12120|628|14.9|16.7|60.8|9.7|4.3|4.5|0|handful=30|
Brazil nuts|12078|659|14.3|11.7|67.1|7.5|2.3|16.1|3|nut=5;3=15|
Pine nuts|12147|673|13.7|13.1|68.4|3.7|3.6|4.9|2|tbsp=10|
Peanuts, roasted salted|16090|587|24.4|21.3|49.7|8.4|4.9|7.7|410|handful=30;cup=146|
Peanuts, raw|16087|567|25.8|16.1|49.2|8.5|4.7|6.3|18|handful=30|
Mixed nuts|12635|594|17.3|25.4|51.5|9|4.8|6.5|345|handful=30;cup=137|
Trail mix|19059|462|13.8|44.9|29.4|||5.5|229|handful=40;cup=150|scroggin
Peanut butter|16098|598|22.2|22.3|51.4|5|10.5|10.3|426|tsp=8;tbsp=24|spread
Almond butter|12195|614|21|18.8|55.5|10.3|4.4|4.2|7|tbsp=24|spread
Tahini|12166|595|17|21.2|53.8|9.3|0.5|7.5|115|tbsp=20|
Sunflower seeds|12036|584|20.8|20|51.5|8.6|2.6|4.5|9|tbsp=12;handful=30|
Pumpkin seeds|12014|559|30.2|10.7|49|6|1.4|8.7|7|tbsp=12;handful=30|pepitas
Chia seeds|12006|486|16.5|42.1|30.7|34.4||3.3|16|tbsp=14;tsp=5|
Linseeds|12220|534|18.3|28.9|42.2|27.3|1.6|3.7|30|tbsp=13|flaxseed
Sesame seeds|12023|573|17.7|23.4|49.7|11.8|0.3|7|11|tbsp=12|
Coconut, desiccated|12108|660|6.9|23.6|64.5|16.3|7.3|57.2|37|tbsp=6;cup=85|shredded
Potato chips|19411|532|6.4|53.8|34|3.1|0.3|3.4|527|small packet=25;handful=20;share pack 45 g=45|crisps smiths
Corn chips|19056|472|7.1|67.8|20.7|5.4|0.8|2.8|328|handful=30|nachos doritos
Cheese puffs|19008|560|5.8|53.5|36|1.4|3.2|5.4|942|small packet=25|twisties cheezels
Pretzels|19047|384|10|80.4|2.9|3.4|2.2|0.4|1240|handful=30|
Popcorn, air popped|19034|387|12.9|77.8|4.5|14.5|0.9|0.6|8|cup=8;3 cups=24|
Popcorn, buttered|25014|557|7.5|55.2|34|10|0.6|7.2|764|cup=11;bag=85|microwave movie
Muesli bar|19015|471|10.1|64.4|19.8|5.3|28.6|2.4|294|bar=30|snack
Muesli bar, chewy choc chip|19024|466|5.8|63.8|24.9|3.4||14.2|200|bar=35|chewy
Fruit and nut bar|19406|454|8|63.6|20.4|5.6||9.5|254|bar=35|
Protein bar|25017|363|14.2|69.6|3.1|5.7|30.1|1.3|308|bar=60|
Fruit snack roll|19014|371|0.1|85.8|3|0|49.2|0.7|317|roll=21|roll-up leather
Beef jerky|19002|410|33.2|11|25.6|1.8|9|10.8|2081|small pack=35;30 g=30|biltong
Pork crackling|19041|544|61.3|0|31.3|0|0|11.4|1818|30 g=30|
Milk chocolate|19120|535|7.7|59.4|29.7|3.4|51.5|18.5|79|2 squares=10;row=25;bar 50 g=50|cadbury
Dark chocolate|19904|598|7.8|45.9|42.6|10.9|24|24.5|20|2 squares=20;row=30|
White chocolate|19087|539|5.9|59.2|32.1|0.2|59|19.4|90|row=25|
Chocolate bar with caramel and nougat|19135|456|4|71.2|17.2|1|59.7|12|167|bar=53;fun size=17|mars
Peanut chocolate bar|19155|491|7.5|61.5|23.9|2.3|50.5|9.1|239|bar=53;fun size=17|snickers
Caramel wafer chocolate bar|19160|502|4.9|64.8|24.9|1.1|48.2|19|198|bar=50|twix
Wafer chocolate bar|19109|518|6.5|64.6|26|1|48.7|18|54|4 fingers=42|kitkat
Chocolate coated peanuts|19126|519|13.1|49.7|33.5|4.7|37.6|14.6|41|handful=30|m&m
Candy coated chocolates|19141|492|4.3|71.2|21.1|2.8|63.7|13.1|61|packet=45|smarties m&m
Jelly lollies|19106|396|0|98.9|0|0.1|59|0|44|5 lollies=30|gummy snakes sweets candy
Hard lollies|19107|394|0|98|0.2|0|62.9|0|38|3 lollies=18|candy sweets
Marshmallows|19116|318|1.8|81.3|0.2|0.1|57.6|0.1|80|marshmallow=7;5=35|
Caramels|19074|382|4.6|77|8.1|0|65.5|2.5|245|3=30|toffee
Licorice|19112|348|2.6|79.2|2.3|0|39.6|0|287|30 g=30|
Ice cream, vanilla|19095|207|3.5|23.6|11|0.7|21.2|6.8|80|scoop=66;cup=132;2 scoops=132|
Ice cream, chocolate|19270|216|3.8|28.2|11|1.2|25.4|6.8|76|scoop=66;2 scoops=132|
Ice cream, premium|19089|249|3.5|22.3|16.2|0|20.6|10.3|61|scoop=75;half cup=107|
Frozen yoghurt|42187|127|3|21.6|3.6|0|19.9|2.3|63|cup=174;scoop=70|yogurt froyo
Sorbet|19097|144|1.1|30.4|2|1.3|24.3|1.2|46|scoop=75|sherbet gelato
Ice block|19283|79|0|19.2|0.2|0|13.7|0|7|block=75|icy pole
Chocolate coated ice cream|1300|303|5.6|11.9|25.8|1.1|10.8|15.9|56|stick=85|magnum
Jelly|19173|62|1.2|14.2|0|0|13.5|0|75|cup=140;half cup=135|jello
Custard|19201|130|1.4|22.6|3.8|0|17|1|142|half cup=130;cup=260|pudding
Chocolate pudding|19183|142|2.1|23|4.6|0|17.2|1.3|152|tub=110|
Rice pudding|19193|108|3.2|18.4|2.1|0.3|11.6|1.2|97|cup=220|creamed rice
Honey|19296|304|0.3|82.4|0|0.2|82.1|0|4|tsp=7;tbsp=28|
White sugar|19335|387|0|100|0|0|99.8|0|1|tsp=4;tbsp=16;cup=220|
Brown sugar|19334|380|0.1|98.1|0|0|97|0|28|tsp=4;tbsp=16|
Maple syrup|19353|260|0|67|0.1|0|60.5|0|12|tbsp=26|
Golden syrup|19350|283|0|76.8|0.2|0|76.8|0|62|tbsp=27|treacle
Jam|19297|278|0.4|68.9|0.1|1.1|48.5|0|32|tsp=10;tbsp=27|spread conserve strawberry
Marmalade|19303|246|0.3|66.3|0|0.7|60|0|56|tbsp=27|
Chocolate hazelnut spread|19125|541|5.4|62.2|29.7|5.4|54|28.4|41|tsp=10;tbsp=25|nutella
Vegemite|43406|185|23.9|20.4|0.9|6.5|1.6|0|3380|tsp=6;thin spread=3|marmite promite
Chocolate sauce|19348|350|4.6|62.9|8.9|2.8|34.8|4|346|tbsp=25|topping
Cocoa powder|19165|228|19.6|57.9|13.7|37|1.8|8.1|21|tbsp=7|
Malted chocolate drink powder|14317|411|5.1|86.9|4.8|4.8|66.7|2.4|190|tbsp=10;3 tsp=20|milo ovaltine
Drinking chocolate powder|14192|398|6.7|83.7|4|3.7|65.5|2.4|504|3 tsp=20|hot chocolate
Water|14411|0|0|0|0|0|0|0|4|glass=250;bottle=600|
Coffee, black|14209|1|0.1|0|0|0|0|0|2|cup=250;mug=350|long black espresso
Espresso|14210|9|0.1|1.7|0.2|0|0|0.1|14|shot=30;double=60|short black
Instant coffee powder|14214|353|12.2|75.4|0.5|0|0|0.2|37|tsp=2|
Tea, black|14355|1|0|0.3|0|0|0|0|3|cup=250;mug=350|
Green tea|14278|1|0.2|0|0|0|0|0|1|cup=250|
Orange juice|9206|45|0.7|10.4|0.2|0.2|8.4|0|1|cup=260;glass=300|oj
Orange juice, bottled|9209|49|0.7|11.5|0.1|0.3|8.3|0|2|cup=260;bottle=350|oj
Apple juice|9016|46|0.1|11.3|0.1|0.2|9.6|0|4|cup=260;glass=300;popper=250|
Cranberry juice|14242|54|0|13.5|0.1|0|11.9|0|2|cup=260|
Tomato juice|11540|17|0.8|3.5|0.3|0.4|2.6|0|253|cup=250|
Cola|14148|42|0|10.4|0.2|0|9.9|0|3|can=390;375 ml can=390;bottle 600=624|coke pepsi soft drink
Cola, diet|14416|2|0.1|0.3|0|0|0|0|8|can=375;bottle=600|coke zero sugar free pepsi max
Lemonade|14144|41|0.1|10.4|0|0|10.4|0|10|can=385;glass=250|sprite soft drink
Ginger ale|14136|34|0|8.8|0|0|8.8|0|7|can=385|soft drink
Orange soft drink|14150|48|0|12.3|0|0||0|12|can=390|fanta
Tonic water|14155|34|0|8.8|0|0|8.8|0|12|glass=200|
Soda water|14121|0|0|0|0|0|0|0|21|can=375|sparkling mineral
Energy drink|14154|43|0.5|10.2|0|0|10.2|0|39|can=260;500 ml=530|red bull v monster
Energy drink, sugar free|14061|4|0.4|0.4|0|0|0|0|42|can=260|
Sports drink|14460|26|0|6.4|0|0|5.2|0|39|bottle=600;cup=250|powerade gatorade
Iced tea, lemon|14199|45|0|10.8|0.2|0|9.5|0|3|bottle=500;glass=250|
Cordial, made up|14269|46|0.1|11.7|0|0.1|0|0|5|glass=250|squash
Whey protein powder|14066|352|78.1|6.2|1.6|3.1|0|0.8|156|scoop=30;2 scoops=60|shake wpi wpc
Whey protein isolate|14058|359|58.1|29.1|1.2|0|1.2|0.6|372|scoop=30;2 scoops=60|wpi shake
Soy protein powder|14067|388|55.6|28.9|5.6|6.7|22.2|1.1|733|scoop=30|vegan shake
Beer|14003|43|0.5|3.5|0|0|0|0|4|stubby=375;pot=285;schooner=425;pint=570|lager ale
Beer, light|14006|29|0.2|1.6|0|0|0.1|0|4|stubby=375;schooner=425|mid strength
Red wine|14096|85|0.1|2.6|0|0|0.6|0|4|glass=150|
White wine|14106|82|0.1|2.6|0|0|1|0|5|glass=150|sparkling champagne
Spirits (vodka, gin, rum, whisky)|14037|231|0|0|0|0|0|0|1|shot=30;double=60|
Liqueur|14414|336|0.1|46.8|0.3|0|38.3|0.1|8|shot=30|baileys kahlua
Tomato soup|6559|32|0.7|7.5|0.2|0.5|4|0.1|186|bowl=300;cup=250|
Chicken noodle soup|6419|24|1.2|3|0.8|0.5|0|0.2|335|bowl=300;cup=250|
Vegetable soup|6468|28|0.9|4.9|0.8|0.3|1.6|0.1|338|bowl=300;cup=250|
Minestrone|6440|34|1.8|4.7|1|0.4||0.2|254|bowl=300|
Chicken stock|6172|36|2.5|3.5|1.2|0|1.6|0.3|143|cup=250|broth
Tomato sauce|11935|101|1|27.4|0.1|0.3|21.3|0|907|tbsp=20;squeeze=15|ketchup
Barbecue sauce|6150|172|0.8|40.8|0.6|0.9|33.2|0|1027|tbsp=20|bbq
Soy sauce|16123|53|8.1|4.9|0.6|0.8|0.4|0.1|5493|tsp=6;tbsp=20|
Mustard|2046|60|3.7|5.8|3.3|4|0.9|0.2|1104|tsp=5;tbsp=20|
Pasta sauce, tomato|6931|50|1.4|7.4|1.6|1.8|4.9|0.2|437|half cup=130;jar=500|marinara napolitana
Alfredo sauce|6960|535|15.3|36.5|36.4|2|5.4|13.2|2590|half cup=120|carbonara cream
Pesto|6626|418|9.8|10.1|37.6|1.8|6.3|7.1|603|tbsp=20|basil
Salsa|6164|29|1.5|6.6|0.2|1.9|4|0|711|tbsp=18;quarter cup=65|dip
Gravy|6116|53|3.8|4.8|2.4|0.4|0.2|1.2|560|quarter cup=60|
Worcestershire sauce|6971|78|0|19.5|0|0|10|0|980|tsp=6|
Fish sauce|6179|35|5.1|3.6|0|0|3.6|0|7851|tsp=6;tbsp=20|
Oyster sauce|6176|51|1.4|10.9|0.2|0.3|0|0|2733|tbsp=20|
Cheeseburger|21089|308|16.5|28|14.7|2|4.9|6.5|515|burger=110|mcdonalds hamburger
Hamburger, takeaway|21202|256|15.7|22.1|11.6|1.1|3.7|4.8|374|burger=220|burger with the lot
Double cheeseburger|21093|251|12.8|21.2|12.7|||5.3|633|burger=200|
Big burger, two patties|21114|239|15.2|17.8|11.8|||4.7|350|burger=250|big mac
Chicken burger|21102|250|16.3|20.9|11.2|1.4|3.6|2.1|753|burger=185|sandwich schnitzel
Fish burger|21106|279|11.3|26.4|14.6|0.8|3.7|2.8|434|burger=140|filet
Hot chips|21138|312|3.4|41.4|14.7|3.8|0.3|2.3|210|small=80;medium=115;large=155|fries french takeaway
Potato wedges|11410|123|2.7|25.5|2.2|2|0.3|0.6|49|serve=150|
Hash brown|21026|272|2.6|28.9|17|2.7|0.6|2.5|566|hash brown=55|
Onion rings|21130|411|3.9|43.6|25.2|2.7|5.4|4.2|776|serve=80|
Fried chicken pieces|21469|230|23.5|6|12.4|0.1|0|3.3|657|piece=160|kfc
Fried chicken drumstick|21470|267|21.1|7.6|16.9|0.5|0|4.5|591|drumstick=75|kfc
Chicken nuggets|21401|271|19.2|17.2|13.9|1.2|0.4|2.5|769|nugget=16;6 nuggets=96;tender=40|
Pizza, cheese|21224|268|10.4|29|12.3|2.2|3.6|4.3|447|slice=100;2 slices=200|margherita
Pizza, pepperoni|22903|274|14.4|24.7|13.1|2|3.4|4.8|590|slice=100;2 slices=200|
Pizza, meat and vegetable|21226|276|11.3|25.1|14.4|2.2|4.8|5.1|555|slice=110;2 slices=220|supreme takeaway
Hot dog|21118|247|10.6|18.4|14.8|||5.2|684|hot dog=100|
Taco|21487|189|13.3|19.7|6.3|1.2|1.3|2.6|613|taco=80;2 tacos=160|mexican
Burrito, beef and bean|21063|191|11.5|19.5|7.5|3|2.2|2.9|570|burrito=230|mexican
Nachos|21080|219|6.2|21.4|12.5|3.7|1.6|2.5|348|serve=250|mexican
Fried rice|36602|174|4|32.8|3|1.1|0.6|0.5|387|cup=140;serve=300|chinese takeaway
Sweet and sour pork|36622|270|8.9|23.3|15.7|1|10.3|2.7|304|cup=160;serve=300|chinese
Sweet and sour chicken|36621|250|10.1|23.9|12.7|1|11.5|1.9|246|cup=160;serve=300|chinese
Beef and broccoli stir fry|36603|105|7.1|7.3|5.3|1.5|2.4|1|409|cup=200;serve=350|chinese
Kung pao chicken|36619|129|9.8|6.9|7|1.5|3|1.4|402|cup=160;serve=300|chinese satay
Lemon chicken|36629|262|14.5|22.5|12.7|0.8|13.6|2.4|553|serve=250|chinese
Chow mein|36623|85|6.8|8.3|2.8|1|1.7|0.5|311|serve=350|chinese noodles
Vegetable spring roll|36601|250|8.3|27.3|11.9|2.6||2.1|468|roll=90;mini=35|
Macaroni cheese|32005|164|6.7|23.1|5|1.2|1.6|1.6|460|cup=200|mac
Lamb mince, raw|17353|255|17.1|0|20.7|0|0|9.9|77|100 g=100;500 g pack=500|ground
Chicken mince, raw|5332|143|17.4|0|8.1|0|0|2.3|60|100 g=100;500 g pack=500|ground
Pork mince, raw|10219|263|16.9|0|21.2|0|0|7.9|56|100 g=100;500 g pack=500|ground
Chocolate coated biscuit|18174|500|4|66.8|25.8|2.2|37.3|17.2|265|biscuit=18;2=36|tim tam cookie
Icing sugar|19336|389|0|99.8|0|0|97.8|0|2|tbsp=10;cup=125|powdered
Miso paste|16112|198|12.8|25.4|6|5.4|6.2|1|3728|tbsp=20|
Gouda or edam|1022|356|24.9|2.2|27.4|0|2.2|17.6|819|slice=21;30 g=30|cheese
Wheat biscuits||338|13|72.4|2.5|11.1|2.4|0.4|273|biscuit=15;2 biscuits=30;4 biscuits=60|weetbix weet-bix vita brits cereal breakfast
Spaghetti bolognese||136|8.8|16.1|4|1.5|1.6|1.2|165|bowl=450;large bowl=600|spag bol pasta mince
Bolognese sauce||134|12.7|4.6|7.3|1.5|2.7|2.3|336|half cup=130;cup=260|spag bol meat sauce
Lasagne||164|10.7|13.8|7.1|1.2|2.4|3.6|274|piece=350;large piece=450|lasagna pasta
Chicken schnitzel||252|22.1|13.4|11.5|0.7|0.9|1.5|151|schnitzel=180;large=250|crumbed schnitty
Chicken parmigiana||221|18.5|10.4|11.3|0.9|1.6|3|340|parmi=300;large=400|parma parmy pub
Butter chicken||173|14.1|3.8|11.3|1.4|2.3|5.7|322|cup=250;serve=300|curry indian
Green curry, chicken||160|10|4.7|11.8|||7.1|184|cup=250;serve=300|thai curry
Beef curry||192|15.3|3.7|12.7|1.7|1.8|4|286|cup=250;serve=300|indian
Vegetable curry||117|3.3|13.2|6.5|3.6|2.2|3.7|211|cup=250;serve=350|vegan
Lentil dhal||118|6.7|16.2|3.6|6.6|2.2|0.3|244|cup=250;serve=300|dal curry
Chicken stir fry with vegetables||116|13.5|5.2|4.5|1.6|2|0.9|379|cup=200;serve=350|
Beef stir fry with vegetables||148|11.3|5.4|9|1.7|2.1|2.8|383|cup=200;serve=350|
Beef stew||144|11.1|9.4|6.7|1.1|1.8|2.6|68|cup=250;bowl=350|casserole
Shepherd's pie||153|8.7|11.7|7.8|1.5|2.1|2.7|206|serve=350|cottage pie mash
Meat pie||303|9.4|25.6|17.9|1.2|1.5|4.8|311|pie=175;party pie=45|aussie steak mince
Sausage roll||406|12.1|26.5|27.7|1.1|1.1|6.2|449|roll=130;party size=35|
Fried fish and chips||272|7.7|30.9|13|2.6|0.4|2.1|360|serve=350;small=250|takeaway chippy
Meatballs||291|18.3|8.9|19.6|0.7|1.2|7.3|506|meatball=30;4 meatballs=120|rissoles
Meatloaf||279|16.8|12.5|17.6|0.8|3.3|6.5|552|slice=120|
Quiche Lorraine||345|11.4|18.7|24.9|1.1|2.4|11.4|387|slice=150|pie
Frittata, vegetable||137|8.8|3.3|9.9|0.7|1.5|3.4|165|slice=150|egg
Chicken Caesar salad||197|15.4|5.6|12.3|1|1.1|2.9|354|bowl=256;small=180|
Greek salad||93|2.6|4.3|7.6|1|2.3|2.7|183|bowl=260;side=130|fetta
Garden salad, no dressing||19|0.9|4.3|0.2|1.3|2.2|0|16|bowl=180;side=90|green
Garden salad with dressing||66|0.9|4.4|5.3|1.2|2.4|0.7|16|bowl=195;side=100|green
Chicken salad||119|13.1|2.5|6.3|1.1|0.9|1.1|35|bowl=300|grilled
Roast vegetables||119|1.7|14|6.8|2|3.2|1|235|cup=150;serve=200|potato pumpkin baked
Pumpkin soup||40|1.6|5.1|1.7|0.8|2.4|0.8|183|bowl=300;cup=250|
Miso soup||19|1.6|1.7|0.8|0.4|0.4|0.1|204|bowl=250|japanese
Ham and cheese toastie||317|14.1|26.5|17.1|1.7|2.9|8.9|757|toastie=140|toasted sandwich jaffle
Cheese and tomato sandwich||242|8.4|23.5|12.8|1.6|3.4|4.7|379|sandwich=160|
Ham salad sandwich||159|7.8|17.3|6.6|2.8|2.4|1.5|404|sandwich=216|
Chicken salad sandwich||190|14.4|15.7|7.5|2.4|2.2|1.4|225|sandwich=221|roll
Egg and lettuce sandwich||242|9|19.5|14|1.1|2.9|2.9|308|sandwich=185|
Tuna sandwich||183|12|17.2|7.5|2.5|2|1.3|314|sandwich=196|
BLT sandwich||260|9.8|22.6|14.3|1.5|3.3|3.4|561|sandwich=170|bacon
Vegemite toast||334|9.1|45.4|13.2|2.8|5.1|6.9|758|slice=41;2 slices=82|butter buttered
Peanut butter toast||391|13.3|44|19.5|3.6|7.6|3.9|501|slice=49;2 slices=98|
Avocado toast||198|6.2|22.5|10.2|6.5|2.2|1.6|303|slice=100;2 slices=200|smashed avo
Chicken and salad wrap||193|12.1|15|9.1|1.5|2|2|277|wrap=260|
Doner kebab, chicken||199|10.4|16.1|10.1|1.4|2.5|2.4|312|kebab=355|takeaway yiros souvlaki
Doner kebab, lamb||231|10.4|16.1|13.7|1.4|2.5|4.2|305|kebab=355|takeaway yiros souvlaki gyro
Halal snack pack||329|10.3|23.8|21.3|2|2.4|6|312|small=300;large=500|hsp kebab chips
Sushi roll, tuna||141|5|19.7|4.4|||0.7|79|roll=145;piece=30|maki japanese
Sushi roll, chicken||157|5.7|19|6.2|||1.1|51|roll=155;piece=30|maki teriyaki
Sushi roll, salmon and avocado||148|5.5|20.9|4.6|||0.9|12|roll=142;piece=30|maki nigiri
Poke bowl, salmon||138|6.5|15.1|5.8|||1.1|135|bowl=465|
Burrito bowl, chicken||138|9.8|14.7|4.4|2.3|0.9|1.7|60|bowl=505|mexican
Pad thai, chicken||162|9.4|15.6|6.8|1|3.2|1.4|283|serve=420;half=210|thai noodles
Laksa, chicken||114|6.1|8.1|6.5|0.9|0.9|3.9|186|bowl=540|noodle soup
Pho, beef||82|5.2|9.2|2.5|0.4|1.1|0.9|197|bowl=695|vietnamese noodle soup
Fried rice, home made||147|5.2|18.6|5.5|1.1|0.9|1.3|310|cup=150;serve=320|egg
Dim sim||212|10|23.1|8.5|1.4|1|3.1|280|dim sim=50;3=150|dumpling steamed
Pork dumplings||207|9.3|25.8|7.1|1.5|0.8|2.6|210|dumpling=25;6=150|gyoza wonton
Gnocchi, cooked||169|4.7|35.5|0.7|2|0.7|0.2|319|cup=190;bowl=250|potato pasta
Crumpet||209|6.3|43.6|0.7|1.9|1.1|0.1|392|crumpet=50;2 crumpets=100|
Porridge, made with milk||117|5.5|14.9|4|1.7|4.5|1.9|39|bowl=280;large=350|oatmeal oats
Wheat biscuits with milk||107|4.8|16|3.1|1.9|4.6|1.6|79|2 biscuits and milk=180;4 biscuits and milk=360|weetbix cereal breakfast
Overnight oats||130|6.3|18.4|3.8|3.3|5.5|1.2|39|jar=275|bircher
Banana smoothie||73|3|11.3|2.1|0.7|8.7|1.2|37|glass=387|milkshake
Milkshake, chocolate||115|3.3|13.5|5.3|0.4|10.8|3|76|regular=350|thickshake
Protein shake with milk||77|10.1|4.9|1.9|0.3|4.6|1.2|57|shake=330|whey
Flat white||49|2.4|4|2.5|0|3.8|1.4|36|small=180;regular=250;large=360|coffee
Flat white, skim||28|2.6|4.2|0.1|0|3.9|0.1|35|small=180;regular=250;large=360|coffee
Cappuccino||49|2.5|4.2|2.5|0.2|3.8|1.4|36|small=180;regular=250;large=360|coffee
Latte||52|2.6|4.2|2.7|0|4.1|1.5|38|small=200;regular=280;large=400|coffee
Soy latte||46|2.7|5.5|1.5|0.5|3.3|0.2|44|small=200;regular=280;large=400|coffee
Long black with milk||8|0.5|0.6|0.4|0|0.6|0.2|7|cup=250;mug=350|white coffee instant
Tea with milk||8|0.4|0.8|0.4|0|0.6|0.2|8|cup=250;mug=350|white
Hot chocolate||86|3.4|10.6|3.3|0.3|9.5|1.9|77|mug=270|cocoa
Milk with chocolate malt||87|3.3|10.9|3.4|0.4|9.6|1.9|54|glass=270|milo
Iced coffee||88|2.7|10.1|4.2|0.1|9.6|2.5|45|glass=333|
Chai latte||62|2.2|8.3|2.3|0|8.3|1.3|31|regular=252;large=350|
Lamington||361|4.8|60.2|13.2|3.8|42.7|9.5|362|lamington=75|cake
Anzac biscuit||509|7.2|66.6|25.3|5.2|32.8|17.3|131|biscuit=25;2 biscuits=50|cookie
Pavlova with cream and fruit||235|3.2|38.1|8.6|0.9|36.6|5.4|41|slice=130|meringue dessert
Sweet chilli sauce||169|0.5|42.6|0.1|0.3|40.8|0|779|tbsp=23|
Guacamole||131|1.8|8.2|11.4|5.6|1.2|1.7|308|tbsp=20;quarter cup=60|avocado dip
Tzatziki||91|7.2|4|5.3|0.1|2.9|1.4|217|tbsp=20;quarter cup=60|yoghurt dip
Curry paste||369|4.2|19.8|33|11.5|1.7|2.6|1953|tbsp=20|indian thai
`;
if (typeof module !== 'undefined') module.exports = {FOOD_ROWS};
