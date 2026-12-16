package httpserver

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

// People read these messages. They say what happened and what to do, in
// plain words, never how the code is built or who was told.
var developerWords = regexp.MustCompile(`(?i)\b(uuid|json|request body|route|callback|slug|hash|payload|endpoint|null|nil|workflow|credential|server|internal|logs?|something went wrong|on our side|the team|been told)\b|_id\b`)

// userMessages returns every message written by writeError or writeProblem,
// and every constant named like a message, across the server code.
func userMessages(t *testing.T) map[string]string {
	t.Helper()
	found := map[string]string{}
	err := filepath.WalkDir("..", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return err
		}
		set := token.NewFileSet()
		file, err := parser.ParseFile(set, path, nil, 0)
		if err != nil {
			return err
		}
		ast.Inspect(file, func(node ast.Node) bool {
			switch n := node.(type) {
			case *ast.CallExpr:
				if name, ok := n.Fun.(*ast.Ident); ok && (name.Name == "writeError" || name.Name == "writeProblem") && len(n.Args) >= 4 {
					if lit, ok := n.Args[3].(*ast.BasicLit); ok && lit.Kind == token.STRING {
						text, _ := strconv.Unquote(lit.Value)
						found[set.Position(lit.Pos()).String()] = text
					}
				}
			case *ast.ValueSpec:
				for i, name := range n.Names {
					if i < len(n.Values) && regexp.MustCompile(`^(msg|Msg|UserMessage)`).MatchString(name.Name) && !strings.HasPrefix(name.Name, "MsgAdmin") {
						if lit, ok := n.Values[i].(*ast.BasicLit); ok && lit.Kind == token.STRING {
							text, _ := strconv.Unquote(lit.Value)
							found[set.Position(lit.Pos()).String()] = text
						}
					}
				}
			}
			return true
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return found
}

func TestErrorMessagesSayWhatHappenedInPlainWords(t *testing.T) {
	messages := userMessages(t)
	if len(messages) < 100 {
		t.Fatalf("expected to find the server's messages, found %d", len(messages))
	}
	for at, text := range messages {
		if word := developerWords.FindString(text); word != "" {
			t.Errorf("%s: %q uses %q; say what happened and what to do instead", at, text, word)
		}
	}
}
