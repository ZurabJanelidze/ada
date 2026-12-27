/* Background windows around the portraits. Coordinates are measured on the
   original 1254 px artwork and include the edge of the hair, collar and any
   accessories. Each side returns to the outer border before the shoulder. */
(() => {
  'use strict';
  const contours={
    leo:[
      'M0 0H350 L300 113 Q270 141 272 176 Q253 205 270 259 Q292 279 286 310 L327 342 Q341 457 397 472 Q396 549 430 607 C393 625 427 685 360 720 Q239 793 116 830 L0 874Z',
      'M1254 0H907 L943 116 Q978 151 973 191 Q983 238 954 270 L954 308 L925 343 Q916 455 857 473 Q855 545 827 607 C867 632 825 684 899 721 Q1014 803 1146 831 L1254 875Z'
    ],
    anna:[
      'M0 0H362 Q276 145 247 232 C183 273 207 323 180 372 L185 438 C144 498 177 596 240 633 Q327 709 446 691 C431 807 180 788 69 860 L0 917Z',
      'M1254 0H915 Q981 121 986 251 Q1032 363 1000 425 Q1038 571 922 613 Q866 645 803 637 C821 779 1119 805 1184 858 L1254 899Z'
    ],
    cole:[
      'M0 0H369 L329 117 Q301 157 333 191 L365 267 Q342 264 345 323 Q349 448 407 442 Q411 508 432 554 L433 621 C401 633 418 668 380 690 Q262 769 139 795 Q47 815 0 868Z',
      'M1254 0H888 L927 103 Q922 185 890 240 L885 267 Q914 262 905 346 Q899 442 847 443 Q842 508 821 554 L821 621 C852 633 835 668 873 690 Q985 763 1102 791 Q1207 820 1254 868Z'
    ],
    lisa:[
      'M0 0H408 Q380 92 338 135 Q312 179 300 224 Q281 263 279 335 L304 391 Q266 467 306 497 Q320 528 368 540 C383 592 293 591 332 700 L371 737 Q289 777 175 795 Q57 818 0 940Z M420 585 Q419 553 429 542 Q446 580 475 605 C481 698 472 700 406 730 Q398 679 418 642 Q434 612 420 585Z',
      'M1254 0H841 Q923 108 946 186 L959 331 Q964 421 932 483 L950 557 L982 674 Q1012 719 1009 773 C1072 808 1191 784 1254 936Z'
    ],
    jake:[
      'M0 0H383 Q297 138 351 269 Q327 305 358 399 Q374 467 412 467 Q415 524 432 562 L432 603 C397 612 417 693 377 715 Q225 794 112 826 L0 880Z',
      'M1254 0H881 Q944 135 903 269 Q931 302 891 403 Q866 468 839 468 Q839 532 817 568 L817 603 C855 612 833 693 874 715 Q1021 794 1141 826 L1254 881Z'
    ],
    iris:[
      'M0 0H409 C318 44 193 87 193 201 Q208 325 343 379 Q312 420 350 474 Q326 510 376 555 Q334 588 366 661 L412 655 Q381 623 406 588 Q422 547 370 506 L399 478 L422 482 Q429 542 473 591 L477 657 C445 666 465 700 423 725 C285 809 118 767 0 939Z',
      'M1254 0H845 C952 43 1067 105 1061 208 Q1047 320 908 385 Q938 428 897 480 Q917 508 882 546 Q914 594 881 636 L843 637 Q868 608 839 562 Q831 528 883 498 L853 476 L831 481 Q823 543 778 592 L777 657 C809 669 791 702 836 730 C965 808 1138 774 1254 942Z'
    ],
    milo:[
      'M0 0H359 L310 119 Q271 137 264 184 L273 238 Q273 269 248 278 L259 299 L252 347 L296 340 Q285 406 355 421 L363 467 L391 492 L422 515 L448 572 C391 596 343 634 341 682 L332 715 Q250 761 124 801 Q48 831 0 899Z',
      'M1254 0H902 Q954 120 948 158 L959 171 L1003 205 L986 228 L949 235 L981 265 L970 310 L956 343 L939 357 L928 413 L889 448 Q896 499 840 510 L815 573 C860 596 905 635 912 682 L921 715 Q1002 761 1121 801 Q1205 831 1254 899Z'
    ]
  };
  // adaStreams uses the coordinates of the uncropped logo. Transform each
  // path once so the draw clip and pointer hit test use exactly the same mask.
  const size=712, scale=size/1254;
  const masks=new Map();
  for(const [name,paths] of Object.entries(contours)){
    const mask=new Path2D();
    mask.addPath(new Path2D(paths.join(' ')),{a:scale,d:scale,e:56.5,f:21.5});
    masks.set(name,mask);
  }
  const plane=document.createElement('canvas');
  plane.width=plane.height=size;
  const sky=plane.getContext('2d');
  window.teamBackdrop=function({host,profile,g,pointer,time},dt){
    const mask=masks.get(host.dataset.teamPortrait);
    if(!sky||!mask||!window.adaStreams)return;
    sky.save();
    sky.clearRect(0,0,size,size);
    sky.translate(-56.5,-21.5);
    const at=pointer&&{x:pointer.x*scale+56.5,y:pointer.y*scale+21.5};
    window.adaStreams(sky,time,at,dt,mask);
    sky.globalCompositeOperation='source-in';
    sky.fillStyle=profile.hue;
    sky.fillRect(56.5,21.5,size,size);
    sky.restore();
    g.save();
    g.globalAlpha=.52;
    g.drawImage(plane,0,0,1254,1254);
    g.restore();
  };
})();
