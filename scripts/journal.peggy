// Match the source layer's UTF-16 offsets, including its final logical line.
{
  let block = false;
  let line = 1;
  function node(start, bodyStart, kind, bodyEnd, end) {
    if (kind === "block-comment-start") block = true;
    if (kind === "block-comment-end") block = false;
    return { kind, line: line++, start, end, bodyStart, bodyEnd };
  }
}

Journal = rows:Terminated* last:Final { rows.push(last); return rows; }
Terminated = start:Offset Bom a:Offset kind:Kind Rest b:Offset Newline end:Offset {
  return node(start, a, kind, b, end);
}
Final = start:Offset Bom a:Offset kind:Kind Rest end:Offset !. {
  return node(start, a, kind, end, end);
}
Offset = "" { return offset(); }
Bom = (&{ return offset() === 0; } "\uFEFF")?
Newline = "\r\n" / "\n"
End = Newline / !.
Rest = (!Newline .)*
Kind
  = &{ return block; } "end comment" Space* &End { return "block-comment-end"; }
  / &{ return block; } { return "block-comment-body"; }
  / "comment" &End { return "block-comment-start"; }
  / Space* &End { return "blank"; }
  / Space* [;#] { return "comment"; }
  / Space { return "posting"; }
  / Date &(Space / ";" / End) { return "transaction"; }
  / Directive { return "directive"; }
  / "" { return "unknown"; }
Date = (Digit Digit Digit Digit Sep)? Part Sep Part
Part = Digit Digit?
Digit = [0-9]
Sep = [-/.]
Directive = "Y" Digit / ("account" / "include" / "commodity" / "decimal-mark" / "alias" / "apply" / "end" / "payee" / "tag" / "D" / "P" / "Y" / "year") &(Space / End)
Space = !Newline [ \t\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]
