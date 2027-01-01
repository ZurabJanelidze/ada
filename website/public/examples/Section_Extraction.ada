// @displays v1 {"writer":"leo","enabled":true,"entries":[],"templateSyntax":"latex","groupedConjunction":true}
Theory (Shapes).
Formulators 1. tile, Square(), Rectangle(), Polygon(), Blue().
Axiom 2. For any shape, if Square(shape) then Rectangle(shape).
Axiom 3. For any shape, if Rectangle(shape) then Polygon(shape).

Theory (Tiles).
Inherit Theory Shapes.
Section (Blue objects).
Formulators A.1. x.
Axiom A.2. Blue(x).
Subsection (Squares).
Axiom A1.1. Square(x).
Theorem A1.2. Rectangle(x).
Proof. By applying Axiom 2 with x, we get Rectangle(x). QED.
Theorem A1.3. Polygon(x).
Proof. By applying Axiom 3 with x, we get Polygon(x). QED.
Subsection (Two consequences).
Axiom A2.1. Square(x).
Theorem A2.2. Rectangle(x), Polygon(x).
Proof. By applying Theorem A1.2, we get Rectangle(x). By applying Theorem A1.3, we get Polygon(x). Conclude Rectangle(x), Polygon(x) by citation. QED.
End Section.

Theory (Examples).
Inherit Theory Shapes.
Section (The blue tile).
Axiom A.1. Blue(tile).
Subsection (A square tile).
Axiom A1.1. Square(tile).
Theorem A1.2. Polygon(tile).
Proof. By applying Tiles.Theorem A1.3 with tile, we get Polygon(tile). QED.
End Section.
