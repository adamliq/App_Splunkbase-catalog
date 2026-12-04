import styled from 'styled-components';
import Card from '@splunk/react-ui/Card';

export const Tile = styled(Card)`
  flex: 1;
  min-width: 220px;
`;

export const TileValue = styled.div`
  font-size: 40px;
  font-weight: 600;
  padding: 8px 16px 16px;
  color: ${(props) => (props.$bg ? '#ffffff' : 'inherit')};
`;

export const TileBody = styled.div`
  background: ${(props) => props.$bg || 'transparent'};
  border-radius: 4px;
`;

export const Badge = styled.span`
  display: inline-block;
  padding: 2px 10px;
  border-radius: 3px;
  background: ${(props) => props.$bg};
`;

export const FiltersRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  align-items: flex-end;
`;

export const FilterField = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;

  label {
    font-size: 12px;
    color: #6e7676;
  }
`;

export const TilesRow = styled.div`
  display: flex;
  gap: 16px;
  margin-bottom: 24px;
  flex-wrap: wrap;
`;

export const AMBER = '#8a5a00';
export const GREEN = '#53a051';
export const RED = '#dc4e41';
export const BADGE_GREEN = '#E6F4E6';
export const BADGE_AMBER = '#FCEEDC';
export const BADGE_BLUE = '#E3EEFB';
