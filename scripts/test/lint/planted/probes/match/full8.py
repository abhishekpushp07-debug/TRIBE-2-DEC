from dataclasses import dataclass


@dataclass(frozen=True)
class A:
    x: int


@dataclass(frozen=True)
class B:
    x: int


@dataclass(frozen=True)
class C:
    x: int


@dataclass(frozen=True)
class D:
    x: int


@dataclass(frozen=True)
class E:
    x: int


@dataclass(frozen=True)
class F:
    x: int


@dataclass(frozen=True)
class G:
    x: int


@dataclass(frozen=True)
class H:
    x: int


State = A | B | C | D | E | F | G | H


def show(s: State) -> str:
    match s:
        case A():
            return "a"
        case B():
            return "b"
        case C():
            return "c"
        case D():
            return "d"
        case E():
            return "e"
        case F():
            return "f"
        case G():
            return "g"
        case H():
            return "h"
